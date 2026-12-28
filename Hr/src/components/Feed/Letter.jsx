export default function Letter(){
 return <svg className="df-letter" viewBox="0 0 320 236" aria-hidden="true">
 <defs>
 {[
 ['fold','#bdacff','#7950eb'],['flap','#ab88ff','#6038cf'],['rose','#ff9d95','#ec3563'],['gold','#ffe58e','#ff962f']
 ].map(([id,a,b])=><linearGradient key={id} id={'df-'+id} x2=".32" y2="1"><stop stopColor={a}/><stop offset="1" stopColor={b}/></linearGradient>)}
 <path id="df-glint" d="M0 -18 Q2 -2 15 0 Q2 2 0 18 Q-2 2 -15 0 Q-2 -2 0 -18"/>
 </defs>
 <circle cx="169" cy="120" r="108" fill="#ffffff48"/>
 <circle cx="169" cy="120" r="133" fill="none" stroke="white" opacity=".55"/>
 <ellipse cx="165" cy="212" rx="90" ry="7" fill="#5e38b51c"/>
 <g transform="rotate(-10 165 130)">
 <path fill="#6642c7" d="M80 108L152 46Q164 36 177 46L250 108V184Q250 200 234 200H96Q80 200 80 184Z"/>
 <g className="df-note">
 <rect x="97" y="53" width="135" height="125" rx="12" fill="#d8caff"/>
 <rect x="97" y="49" width="135" height="125" rx="12" fill="#fffefa"/>
 <path stroke="#ded6fa" strokeWidth="5" strokeLinecap="round" d="M131 127H198M143 139H186"/>
 <path className="df-love" fill="url(#df-rose)" d="M165 114C111 83 153 56 165 78C181 55 217 84 165 114"/>
 </g>
 <path fill="url(#df-fold)" d="M80 108L172 163L250 108V185Q250 200 235 200H95Q80 200 80 185Z"/>
 <path fill="url(#df-flap)" d="M250 108V185Q250 200 235 200H101Z"/>
 <path fill="url(#df-fold)" stroke="#cebfff" strokeWidth="1.2" d="M83 194L154 145Q165 137 176 145L247 194Q243 200 235 200H95Q87 200 83 194Z"/>
 </g>
 <g className="df-sparks" fill="url(#df-gold)">
 <use href="#df-glint" transform="translate(62 75) scale(1.2)"/><use href="#df-glint" transform="translate(259 42) scale(.85)"/><use href="#df-glint" transform="translate(283 150) scale(.62)"/>
 <circle cx="72" cy="182" r="5"/><circle cx="218" cy="20" r="3" fill="#9060e9"/>
 <path d="M34 141q28-12 17-19t-9 9" stroke="#fd7895" fill="none" strokeWidth="5" strokeLinecap="round"/>
 <path d="M274 104q-5-15 7-11t-1 10q-6 4 10 9" fill="none" stroke="#9973f5" strokeWidth="5" strokeLinecap="round"/>
 <path fill="#ff8194" d="M102 39l6-4 9 12-6 4zM265 180l6 4-8 12-6-4z"/>
 </g></svg>
}
