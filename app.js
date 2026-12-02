const socket=io();let state=null,selected=new Set(),roomCode='',myId=null,toastTimer;
const $=id=>document.getElementById(id);
function showToast(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2600)}
function notice(id,msg){$(id).textContent=msg||''}
function playerName(){return $('playerName').value.trim()||'Player'}
function showOnly(which){['lobby','waiting','game','roundOver','gameOver'].forEach(id=>$(id).hidden=id!==which)}
socket.on('connect',()=>{$('connection').textContent='Connected'});socket.on('disconnect',()=>{$('connection').textContent='Reconnecting…'});
socket.on('joined',({code})=>{roomCode=code;$('inviteCode').textContent=code;$('roomCodeTop').textContent=code;$('roomPill').hidden=false;showOnly('waiting');});
socket.on('notice',({message})=>{showToast(message);notice('lobbyNotice',message);notice('waitingNotice',message)});
socket.on('state',s=>{state=s;myId=socket.id;selected=new Set([...selected].filter(id=>s.myHand?.some(c=>c.id===id)));render();});
$('createBtn').onclick=()=>{notice('lobbyNotice','');socket.emit('createRoom',{name:playerName()})};
$('joinBtn').onclick=()=>{notice('lobbyNotice','');const code=$('joinCode').value.trim().toUpperCase();if(code.length!==6)return notice('lobbyNotice','Enter the six-character room code.');socket.emit('joinRoom',{name:playerName(),code})};
$('joinCode').addEventListener('input',e=>e.target.value=e.target.value.toUpperCase());
$('copyBtn').onclick=async()=>{try{await navigator.clipboard.writeText(roomCode);showToast('Invite code copied!')}catch{showToast('Your room code is '+roomCode)}};
$('startBtn').onclick=()=>socket.emit('startGame');
$('drawDeck').onclick=()=>socket.emit('draw',{from:'deck'});$('drawDiscard').onclick=()=>socket.emit('draw',{from:'discard'});
$('discardBtn').onclick=()=>{if(selected.size!==1)return showToast('Select exactly one card to discard.');socket.emit('discard',{cardId:[...selected][0]});selected.clear()};
$('bookBtn').onclick=()=>meld('book');$('runBtn').onclick=()=>meld('run');function meld(kind){if(selected.size<3)return showToast('Select at least three cards.');socket.emit('meld',{cardIds:[...selected],kind});selected.clear()}
$('nextRoundBtn').onclick=()=>socket.emit('nextRound');
function isMineTurn(){return state&&state.currentPlayer===socket.id&&state.status==='playing'}
function cardColor(c){if(c.wild)return 'gold-card';return ['hearts','diamonds'].includes(c.suit)?'red-card':'black-card'}
function suitSymbol(s){return ({stars:'✦',hearts:'♥',clubs:'♣',spades:'♠',diamonds:'♦',joker:'★'})[s]||'★'}
function cardHTML(c,small=false){const cls=cardColor(c)+(c.wild?' wild-card-face':'');const rank=c.wild?'★':c.rank;return `<div class="${small?'mini-card':'playing-card '+cls}" data-id="${c.id}">${small?`<span>${rank}${suitSymbol(c.suit)}</span>`:`<span class="corner">${rank}<br>${suitSymbol(c.suit)}</span><span class="symbol">${suitSymbol(c.suit)}</span><span class="rank">${rank}</span><span class="suit-name">${c.wild?'JOKER':c.suit.toUpperCase()}</span><span class="corner bottom">${rank}<br>${suitSymbol(c.suit)}</span>`}</div>`}
function render(){if(!state)return;if(state.status==='lobby'){showOnly('waiting')}else if(state.status==='playing'){showOnly('game')}else if(state.status==='roundOver'){showOnly('roundOver')}else if(state.status==='gameOver'){showOnly('gameOver')}
$('roomCodeTop').textContent=state.code;$('roomPill').hidden=false;
if(state.status==='lobby'){
 $('waitingPlayers').innerHTML=state.players.map((p,i)=>`<div class="waiting-player"><div class="avatar">${['♛','♜','♞'][i]}</div><b>${escapeHTML(p.name)}</b><small>${p.id===state.hostId?'HOST':'PLAYER'}</small></div>`).join('')+Array.from({length:3-state.players.length},()=>'<div class="waiting-player"><div class="avatar">＋</div><b>Waiting…</b><small>OPEN SEAT</small></div>').join('');
 $('waitingStatus').textContent=state.players.length===3?'All players are here. Ready when you are.':`Waiting for ${3-state.players.length} more player${3-state.players.length===1?'':'s'}…`;$('startBtn').disabled=state.players.length!==3||socket.id!==state.hostId;$('startBtn').style.display=socket.id===state.hostId?'inline-block':'none';return;
}
if(state.status==='playing'){
 $('roundTitle').innerHTML=`Round ${state.round} <span>· ${state.round+2} cards</span>`;$('wildRank').textContent=state.wildRank;$('roundTrack').innerHTML=Array.from({length:11},(_,i)=>`<span class="round-dot ${i+1===state.round?'active':i+1<state.round?'done':''}">${i+1}</span>`).join('');
 const others=state.players.filter(p=>p.id!==socket.id);$('opponents').innerHTML=others.map(p=>`<div class="opponent ${p.id===state.currentPlayer?'active':''}"><div class="avatar">${p.id===state.hostId?'♛':'♜'}</div><div><b>${escapeHTML(p.name)}</b><small>${p.handCount} cards · ${p.score} pts</small></div></div>`).join('');
 $('deckCount').textContent=state.deckCount+' cards';$('discardCount').textContent=state.discardCount+' cards';$('drawDiscard').innerHTML=state.discardTop?cardHTML(state.discardTop):'<span class="empty-pile">EMPTY</span>';
 $('tableMelds').innerHTML=state.tableMelds.length?state.tableMelds.map(m=>`<div class="meld-group"><div class="meld-owner">${escapeHTML(m.owner)} · ${m.kind.toUpperCase()}</div><div class="mini-cards">${m.cards.map(c=>cardHTML(c,true)).join('')}</div></div>`).join(''):'<div class="table-empty">Melds played will appear here</div>';
 const mine=isMineTurn();$('turnBanner').textContent=mine?(state.myHand.length?'Your turn — draw a card to begin.':'You have gone out!'):`${state.players.find(p=>p.id===state.currentPlayer)?.name||'A player'} is taking their turn.`;
 $('handCount').textContent=`${state.myHand.length} cards in hand`;$('hand').innerHTML=state.myHand.map(c=>`<div class="playing-card ${cardColor(c)} ${c.wild?'wild-card-face':''} ${selected.has(c.id)?'selected':''}" data-id="${c.id}"><span class="corner">${c.wild?'★':c.rank}<br>${suitSymbol(c.suit)}</span><span class="symbol">${suitSymbol(c.suit)}</span><span class="rank">${c.wild?'★':c.rank}</span><span class="suit-name">${c.wild?'JOKER':c.suit.toUpperCase()}</span><span class="corner bottom">${c.wild?'★':c.rank}<br>${suitSymbol(c.suit)}</span></div>`).join('');
 document.querySelectorAll('#hand .playing-card').forEach(el=>el.onclick=()=>{if(!mine)return;const id=el.dataset.id;selected.has(id)?selected.delete(id):selected.add(id);renderHandOnly()});
 const drew=mine&&state.myHand.length>0&&state.myHand.length>state.round+2-state.tableMelds.filter(m=>m.owner===state.players.find(p=>p.id===socket.id)?.name).reduce((n,m)=>n+m.cards.length,0); // visual hint only
 $('drawDeck').disabled=!mine||state.myHand.length===0||state.myDrew;$('drawDiscard').disabled=!mine||state.myHand.length===0||state.myDrew;
 $('bookBtn').disabled=!mine||selected.size<3;$('runBtn').disabled=!mine||selected.size<3;$('discardBtn').disabled=!mine||selected.size!==1;
 $('handHint').textContent=mine?(state.myDrew?'Select three or more cards to make a book/run, or select one card to discard.':'Draw one card, then make a book/run or discard one card.'):'Your cards stay private. You can select cards when it is your turn.';
 $('scoreStrip').innerHTML=state.players.map(p=>`<div class="score-item">${escapeHTML(p.name)} <b>${p.score} pts</b></div>`).join('');
 }
 if(state.status==='roundOver'){
  const rows=state.roundResults||[];$('resultTitle').textContent=`${state.lastAction}`;$('resultsTable').innerHTML='<div class="result-row" style="font-weight:700;color:#8c7547"><span>PLAYER</span><b>ROUND</b><b>TOTAL</b></div>'+rows.sort((a,b)=>a.total-b.total).map(r=>`<div class="result-row"><span>${escapeHTML(r.name)}</span><b>+${r.points}</b><b>${r.total}</b></div>`).join('');$('nextRoundBtn').textContent=state.round===11?'See final results':'Next round →';$('nextRoundBtn').style.display=socket.id===state.hostId?'inline-block':'none';
 }
 if(state.status==='gameOver'){
 const winner=[...state.players].sort((a,b)=>a.score-b.score)[0];$('winnerTitle').textContent=`${winner.name} takes the crown!`;$('finalScores').innerHTML=[...state.players].sort((a,b)=>a.score-b.score).map((p,i)=>`<div class="result-row"><span>${i===0?'♛ ':''}${escapeHTML(p.name)}</span><b></b><b>${p.score} pts</b></div>`).join('');
 }
}
function renderHandOnly(){if(!state)return;const hand=$('hand');hand.innerHTML=state.myHand.map(c=>`<div class="playing-card ${cardColor(c)} ${c.wild?'wild-card-face':''} ${selected.has(c.id)?'selected':''}" data-id="${c.id}"><span class="corner">${c.wild?'★':c.rank}<br>${suitSymbol(c.suit)}</span><span class="symbol">${suitSymbol(c.suit)}</span><span class="rank">${c.wild?'★':c.rank}</span><span class="suit-name">${c.wild?'JOKER':c.suit.toUpperCase()}</span><span class="corner bottom">${c.wild?'★':c.rank}<br>${suitSymbol(c.suit)}</span></div>`).join('');document.querySelectorAll('#hand .playing-card').forEach(el=>el.onclick=()=>{const id=el.dataset.id;selected.has(id)?selected.delete(id):selected.add(id);renderHandOnly();$('bookBtn').disabled=selected.size<3;$('runBtn').disabled=selected.size<3;$('discardBtn').disabled=selected.size!==1});$('bookBtn').disabled=selected.size<3;$('runBtn').disabled=selected.size<3;$('discardBtn').disabled=selected.size!==1;}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
