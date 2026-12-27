const forest = (start, end, base, slope, scale) =>
  Array.from({length: Math.ceil((end-start)/4)}, (_,i)=>{
    const x=start+i*4
    const h=scale*(.4+Math.sin(i*17.43)**2)
    return <use key={i} href="#fir" transform={`translate(${x} ${base+slope*(x-start)}) scale(${h})`}/>
  })

export default function Valley(){
 return <svg className="valley" aria-hidden="true" viewBox="0 0 1200 260" preserveAspectRatio="none">
  <defs>
   <linearGradient id="sky" x2="0" y2="1"><stop stopColor="#a8a1fb"/><stop offset=".58" stopColor="#ffd1be"/><stop offset="1" stopColor="#ffe9c3"/></linearGradient>
   <linearGradient id="mist"><stop stopColor="#ebe6ff"/><stop offset=".32" stopColor="#ebe6ff" stopOpacity=".93"/><stop offset=".65" stopColor="#ffe3e8" stopOpacity="0"/></linearGradient>
   <path id="fir" d="M0 0h-11l6-11h-4l6-11h-3l6-20 6 20H3l6 11H5L11 0Z"/>
  </defs>
  <rect width="1200" height="260" fill="url(#sky)"/>
  <circle cx="851" cy="128" r="56" fill="#fff4ce"/>
  <g fill="#fff2e6" opacity=".65"><path d="M475 81q35-6 52-4 26-25 46-10 28-54 81-4 24-8 38 8l72 10Z"/><path d="M930 50l65-8q19-24 38-13 44-48 85 6l82 15Z"/></g>
  <path fill="#ce9fc7" d="M300 195L650 99l44 21 35-7 90 46 99-32 51-33 100 48 131-64v182H300Z"/>
  <path fill="#a28ad1" d="M0 218L442 97l49 25 34-9 82 40 84-20 97 40 84 8 96-35 78-52 47 17 107-52v201H0Z"/>
  <path fill="#806cc2" d="M0 237L415 154l71 20 72-27 52 16 105 17 80 26 165-27 92-40 48 3 100-44v162H0Z"/>
  <path fill="#ffd5c5" d="M680 197h310l-27 63H662Z"/>
  <path fill="#edacbd" d="M696 205h129l-66 5 146 7-64 4 164 15H690Z"/>
  <g fill="#5c52ab"><path d="M360 183l194-5 212 43H360ZM868 210l332-85v135Z"/>{forest(550,733,181,.2,.38)}{forest(912,1200,201,-.25,.52)}</g>
  <g fill="#403882"><path d="M0 260v-60l405-31 183 50 140 41ZM768 260l432-98v98Z"/>{forest(408,684,174,.29,.85)}{forest(840,1200,245,-.23,.9)}</g>
  <g fill="#28255f">{forest(1050,1200,274,-.29,2.1)}{forest(491,596,263,.2,1.65)}<path d="M1060 260l140-46v46Z"/></g>
  <rect width="1200" height="260" fill="url(#mist)"/>
  <g stroke="#514175" strokeWidth="2" fill="none" strokeLinecap="round"><path d="M717 65q7 0 10 5 3-7 11-9m16-16q5 0 7 4 3-5 8-6m-83 47q5 0 7 4 3-5 8-6"/></g>
 </svg>
}

