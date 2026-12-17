function art(i){
  let seed=81
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const repeat=(n,f)=>Array.from({length:n},(_,j)=>f(j)).join('')
  const [sky,light,dark]=[
    ['#181434','#906ac1','#241440'],['#df7062','#ffce86','#552636'],
    ['#102750','#60d7df','#111934'],['#165368','#99debe','#04364a']
  ][i]
  const stars=repeat(115,()=>`<circle cx="${rand()*400}" cy="${rand()*190}" r="${rand()*1.6}" fill="white" opacity="${rand()}"/>`)
  const hills=repeat(4,j=>`<path fill="${dark}" opacity="${.27+j*.22}" d="M0 200 ${repeat(81,k=>'L'+k*5+' '+(123+j*19+Math.sin(k/9+j*2)*18+rand()*8))} V202Z"/>`)
  const city=repeat(3,j=>repeat(18,k=>{
    const h=rand()*110+30-j*16
    return `<g transform="translate(${k*25-20+rand()*18} ${190-h})" opacity="${.45+j*.27}"><path fill="${dark}" d="M0 220V0h24v220"/><path stroke="#57badb" d="M0 200V0h24M12 0v-16"/>${repeat(20,l=>`<rect x="${rand()*14+3}" y="${l*7+6}" width="${2+rand()*5}" height="2" fill="${rand()>.4?light:'#ff9276'}"/>`)}</g>`
  }))
  const waves=repeat(9,j=>`<path d="M-5 205V${95+j*12}q70 -55 200 0t215 -10V205" fill="${dark}" opacity="${.3+j*.08}" stroke="#8eebdd" stroke-width="2"/>`)
  return `<svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs><linearGradient id="sky${i}" x2=".25" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="${light}"/></linearGradient>
  <radialGradient id="planet${i}" cx=".22" cy=".12" r=".82"><stop stop-color="#ffe6c2"/><stop offset=".32" stop-color="#de91ce"/><stop offset=".7" stop-color="#7752af"/><stop offset="1" stop-color="#271c51"/></radialGradient>
  <filter id="grain${i}"><feTurbulence baseFrequency=".6" numOctaves="3"/></filter></defs>
  <rect width="400" height="200" fill="url(#sky${i})"/>
  ${[
  stars+'<g transform="rotate(-19 210 100)"><ellipse cx="210" cy="100" rx="180" ry="23" fill="none" stroke="#c69fff" stroke-width="9"/><circle cx="210" cy="100" r="79" fill="url(#planet0)"/><path d="M30 100a180 23 0 0 0 360 0" stroke="#efd4fe" stroke-width="9" fill="none"/><path d="M10 100a200 32 0 0 0 400 0" stroke="#fff1dc" stroke-width="2" fill="none"/></g>',
  '<circle cx="277" cy="76" r="53" fill="#fff2bb"/><path fill="#9d4954" d="M0 161L106 93 160 34 215 98 330 170Z"/><path fill="#ffddae" d="M105 94L160 34 211 95 171 72 174 89 154 65 132 98 138 77Z"/>'+hills,
  stars+'<circle cx="183" cy="90" r="60" fill="#adebed"/>'+city,
  '<circle cx="133" cy="68" r="40" fill="#fff3c9"/>'+waves+'<path fill="#092d40" d="M180 118Q242 7 321 66Q330 49 361 47L337 70Q354 80 355 96Q330 89 317 78Q285 75 263 86L290 102Q261 104 243 96Z"/>'
  ][i]}<rect width="400" height="200" filter="url(#grain${i})" opacity=".15"/></svg>`
}
