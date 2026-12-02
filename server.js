const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true } });
app.use(express.static('public'));
app.get('/health', (_, res) => res.json({ ok: true, game: 'Five Crowns Online' }));
const rooms = new Map();
const SUITS = ['stars','hearts','clubs','spades','diamonds'];
const RANKS = ['3','4','5','6','7','8','9','10','J','Q','K'];
const rankValue = r => RANKS.indexOf(r) + 3;
function makeDeck(){
  const d=[]; let id=0;
  for(let pack=0;pack<2;pack++){
    for(const suit of SUITS) for(const rank of RANKS) d.push({id:'c'+(++id),suit,rank,wild:false});
    for(let j=0;j<3;j++) d.push({id:'c'+(++id),suit:'joker',rank:'★',wild:true});
  }
  for(let i=d.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[d[i],d[j]]=[d[j],d[i]];}
  return d;
}
function roomCode(){return crypto.randomBytes(3).toString('hex').toUpperCase();}
function pubState(room, socketId){
  const me=room.players.find(p=>p.id===socketId);
  return {code:room.code, status:room.status, round:room.round, wildRank:RANKS[room.round-1], currentPlayer:room.players[room.turn]?.id,
    players:room.players.map(p=>({id:p.id,name:p.name,score:p.score,handCount:p.hand.length,ready:p.ready,hasGoneOut:p.hasGoneOut})),
    myHand:me?me.hand:[], myDrew:me?!!me.drew:false, discardTop:room.discard.at(-1)||null, discardCount:room.discard.length, deckCount:room.deck.length,
    tableMelds:room.tableMelds, lastAction:room.lastAction, roundResults:room.roundResults||null, hostId:room.hostId};
}
function broadcast(room){for(const p of room.players) io.to(p.id).emit('state',pubState(room,p.id));}
function err(s,msg){s.emit('notice',{type:'error',message:msg});}
function startRound(room){
  room.deck=makeDeck(); room.discard=[]; room.tableMelds=[]; room.turn=0; room.status='playing'; room.roundResults=null;
  room.players.forEach(p=>{p.hand=room.deck.splice(0,room.round+2);p.ready=false;p.hasGoneOut=false;p.lastTurn=false;});
  room.discard.push(room.deck.pop()); room.lastAction=`Round ${room.round}: ${room.round+2} cards each. ${RANKS[room.round-1]}s are wild.`;
}
function scoreHand(hand, wildRank){return hand.reduce((sum,c)=>sum+(c.suit==='joker'?50:(c.wild||c.rank===wildRank)?20:c.rank==='J'?11:c.rank==='Q'?12:c.rank==='K'?13:Number(c.rank)),0);}
function isBook(cards,wildRank){
  if(cards.length<3)return false; const naturals=cards.filter(c=>!c.wild&&c.rank!==wildRank); return new Set(naturals.map(c=>c.rank)).size<=1;
}
function isRun(cards,wildRank){
  if(cards.length<3)return false; const naturals=cards.filter(c=>!c.wild&&c.rank!==wildRank); if(new Set(naturals.map(c=>c.suit)).size>1)return false;
  const vals=naturals.map(c=>rankValue(c.rank)).sort((a,b)=>a-b); if(new Set(vals).size!==vals.length)return false;
  for(let start=3;start<=14;start++){if(vals.every(v=>v>=start&&v<start+cards.length))return true;} return naturals.length===0;
}
function allMelded(p){return p.hand.length===0;}
function finishRound(room, goOutIndex){
  room.status='roundOver'; const wild=RANKS[room.round-1];
  room.roundResults=room.players.map(p=>{const points=scoreHand(p.hand,wild);p.score+=points;return {id:p.id,name:p.name,points,total:p.score,hand:p.hand};});
  room.lastAction=`${room.players[goOutIndex].name} went out! Round ${room.round} is complete.`; broadcast(room);
}
function nextTurn(room){
  let n=room.turn; for(let i=0;i<room.players.length;i++){n=(n+1)%room.players.length;if(!room.players[n].hasGoneOut){room.turn=n;return;}}
}
io.on('connection', socket=>{
  socket.on('createRoom',({name})=>{
    let code=roomCode();while(rooms.has(code))code=roomCode();
    const player={id:socket.id,name:String(name||'Player 1').slice(0,18),score:0,hand:[],ready:false,hasGoneOut:false,lastTurn:false};
    const room={code,hostId:socket.id,players:[player],status:'lobby',round:1,deck:[],discard:[],turn:0,tableMelds:[],lastAction:'Waiting for two more players.',roundResults:null};
    rooms.set(code,room);socket.join(code);socket.emit('joined',{code});broadcast(room);
  });
  socket.on('joinRoom',({code,name})=>{
    const room=rooms.get(String(code||'').toUpperCase());if(!room)return err(socket,'That room code was not found.');
    if(room.status!=='lobby')return err(socket,'This game has already started.');if(room.players.length>=3)return err(socket,'This room already has three players.');
    room.players.push({id:socket.id,name:String(name||`Player ${room.players.length+1}`).slice(0,18),score:0,hand:[],ready:false,hasGoneOut:false,lastTurn:false});socket.join(room.code);socket.emit('joined',{code:room.code});room.lastAction=`${room.players.at(-1).name} joined the table.`;broadcast(room);
  });
  socket.on('startGame',()=>{const room=[...rooms.values()].find(r=>r.players.some(p=>p.id===socket.id));if(!room)return;if(socket.id!==room.hostId)return err(socket,'Only the host can start the game.');if(room.players.length!==3)return err(socket,'You need exactly three players to start.');room.round=1;startRound(room);broadcast(room);});
  socket.on('draw',({from})=>{const room=[...rooms.values()].find(r=>r.players.some(p=>p.id===socket.id));if(!room||room.status!=='playing')return;const p=room.players[room.turn];if(!p||p.id!==socket.id)return err(socket,'It is not your turn.');if(p.hand.length===0)return err(socket,'You have already gone out.');if(p.drew)return err(socket,'You have already drawn this turn.');let card;
    if(from==='discard'){card=room.discard.pop();if(!card)return err(socket,'The discard pile is empty.');}else{if(!room.deck.length){if(room.discard.length<=1)return err(socket,'No cards remain to draw.');const top=room.discard.pop();room.deck=room.discard.splice(0);for(let i=room.deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[room.deck[i],room.deck[j]]=[room.deck[j],room.deck[i]];}room.discard=[top];}card=room.deck.pop();}
    p.hand.push(card);p.drew=true;room.lastAction=`${p.name} drew a card.`;broadcast(room);
  });
  socket.on('discard',({cardId})=>{const room=[...rooms.values()].find(r=>r.players.some(p=>p.id===socket.id));if(!room||room.status!=='playing')return;const p=room.players[room.turn];if(!p||p.id!==socket.id)return err(socket,'It is not your turn.');if(!p.drew)return err(socket,'Draw a card before discarding.');const i=p.hand.findIndex(c=>c.id===cardId);if(i<0)return err(socket,'That card is not in your hand.');room.discard.push(p.hand.splice(i,1)[0]);p.drew=false;room.lastAction=`${p.name} discarded a card.`;
    if(p.hand.length===0){const firstOut=!room.players.some(q=>q.hasGoneOut);p.hasGoneOut=true;if(firstOut)room.players.forEach(q=>{if(q!==p)q.lastTurn=true;});if(!room.players.some(q=>q.lastTurn&&!q.hasGoneOut)){finishRound(room,room.turn);return;}}
    else if(p.lastTurn){p.lastTurn=false;if(!room.players.some(q=>q.lastTurn&&!q.hasGoneOut)){finishRound(room,room.players.findIndex(q=>q.hasGoneOut));return;}}
    nextTurn(room);broadcast(room);
  });
  socket.on('meld',({cardIds,kind})=>{const room=[...rooms.values()].find(r=>r.players.some(p=>p.id===socket.id));if(!room||room.status!=='playing')return;const p=room.players[room.turn];if(!p||p.id!==socket.id)return err(socket,'It is not your turn.');if(!p.drew)return err(socket,'Draw a card before laying down a meld.');const cards=cardIds.map(id=>p.hand.find(c=>c.id===id));if(cards.length<3||cards.some(c=>!c))return err(socket,'Select at least three cards from your hand.');const valid=kind==='book'?isBook(cards,RANKS[room.round-1]):isRun(cards,RANKS[room.round-1]);if(!valid)return err(socket,kind==='book'?'Those cards do not make a book.':'Those cards do not make a run.');const ids=new Set(cardIds);p.hand=p.hand.filter(c=>!ids.has(c.id));room.tableMelds.push({owner:p.name,kind,cards});room.lastAction=`${p.name} laid down a ${kind}.`;broadcast(room);
  });
  socket.on('nextRound',()=>{const room=[...rooms.values()].find(r=>r.players.some(p=>p.id===socket.id));if(!room||room.status!=='roundOver')return;if(socket.id!==room.hostId)return err(socket,'Only the host can continue.');if(room.round===11){room.status='gameOver';room.lastAction='All 11 rounds are complete!';broadcast(room);return;}room.round++;startRound(room);broadcast(room);});
  socket.on('disconnect',()=>{for(const [code,room] of rooms){const i=room.players.findIndex(p=>p.id===socket.id);if(i>=0){room.players.splice(i,1);if(!room.players.length)rooms.delete(code);else{if(room.hostId===socket.id)room.hostId=room.players[0].id;room.lastAction='A player disconnected. They may rejoin with the room code after refreshing.';broadcast(room);}break;}}});
});
const port=process.env.PORT||3000;server.listen(port,()=>console.log(`Five Crowns Online listening on ${port}`));
