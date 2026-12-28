// A field-guide plate. One side shows the large muscle groups and the other
// the bones and joints. The drawing works for every player appearance.
const mirror=part=>`<g transform="scale(-1 1)">${part}</g>`;
const pair=part=>part+mirror(part);
const arm=`M34 85 Q46 81 55 89 C65 96 61 110 65 123
  L70 144 C77 149 79 156 81 165 L91 193
  Q96 199 104 202 L112 208 Q115 213 110 213 L101 209
  Q101 215 106 225 L109 231 Q109 236 105 235 L98 224
  L102 239 Q102 244 98 242 L92 227
  L95 240 Q95 244 91 242 L85 228 L86 236 Q85 240 82 237
  L75 220 C72 213 78 207 77 199
  C70 184 57 175 54 155 Q43 143 41 122 L32 107Z`;
const leg=`M5 201 Q38 187 42 211 C50 235 50 252 46 267
  L42 293 C45 306 43 310 44 318
  C51 338 46 356 46 374 L47 387 Q46 393 51 398
  L62 407 C67 409 70 410 70 414 Q70 419 61 419
  C57 423 49 420 44 419 Q33 418 31 415 Q28 412 31 405
  Q33 400 32 391 L30 379 C28 365 19 352 20 335
  Q20 322 21 315 Q17 305 16 292 C12 274 1 263 1 228Z`;
const chest=`M-14 53 L-14 66 Q-14 73 -26 77 L-47 85
  C-38 99 -47 110 -39 132 Q-32 154 -34 169 L-40 195
  C-36 220 -11 224 0 224 C11 224 36 220 40 195
  L34 169 Q32 154 39 132 C47 110 38 99 47 85 L26 77
  Q14 73 14 66 L14 53Z`;
const face=`M-23 31 L-24 39 Q-25 42 -23 44 L-29 51
  Q-30 53 -24 54 L-25 56 Q-26 58 -23 59
  L-24 61 L-22 63 Q-23 71 -16 70 L-8 69
  Q0 69 7 64 L14 63 C18 56 24 49 24 38
  Q24 14 -1 14 Q-21 14 -23 31Z`;
const hair=`M-21 40 Q-21 34 -19 32 Q-12 32 -6 28
  Q1 33 -1 43 L2 45 Q6 36 11 42 Q16 51 9 54 L14 64
  Q19 59 22 51 Q32 36 23 23 Q20 17 13 17
  Q12 11 5 10 Q-3 8 -13 12 Q-20 14 -24 11
  Q-24 15 -22 17 Q-29 17 -31 23 Q-33 32 -25 34 L-24 39Z`;
const trunks=`M-35 179 Q0 184 35 179 Q44 202 46 231
  Q27 237 2 236 L0 227 L-2 236 Q-27 237 -46 231 Q-44 202 -35 179Z`;
const defs=`
  <linearGradient id="chartPaper" x1=".05" x2=".92" y1=".12" y2=".72">
    <stop stop-color="#fff3d7"/><stop offset=".6" stop-color="#fdd8ac"/><stop offset="1" stop-color="#eeaa8b"/>
  </linearGradient>
  <linearGradient id="fibers" x1=".2" x2=".84" y1=".1" y2=".72">
    <stop stop-color="#ffb395"/><stop offset=".54" stop-color="#ed7d6c"/><stop offset="1" stop-color="#b54354"/>
  </linearGradient>
  <linearGradient id="pump" x1="0" x2="1" y1="0" y2=".67">
    <stop stop-color="#ffdfab"/><stop offset=".65" stop-color="#f7a988"/><stop offset="1" stop-color="#de7f78"/>
  </linearGradient>
  <linearGradient id="shorts" x1=".19" x2=".85" y1=".05" y2="1">
    <stop stop-color="#984a59"/><stop offset="1" stop-color="#56273e"/>
  </linearGradient>
  <g id="humanOutline">
    ${pair(`<path d="${leg}"/><path d="${arm}"/>`)}
    <path d="${chest}"/><path d="${trunks}"/><path d="${face}"/><path d="${hair}"/>
  </g>`;

const profile=`
  <path fill="#c17465" d="M-14 66L-13 72L-2 82 Q4 73 14 66V55Z"/>
  <path fill="url(#chartPaper)" d="${face}" stroke="#964f4d" stroke-width="1.2"/>
  <path fill="#ec9071" d="M6 40 Q4 39 2 46 Q1 58 -9 64 L-21 68 Q-18 71 -10 68 L3 66 L13 57Z"/>
  <path fill="url(#shorts)" stroke="#582d42" stroke-width="1.4" d="${hair}"/>
  <path d="M-28 25 Q-28 20 -20 20 Q-14 20 -9 16 C-6 14 1 13 6 15
    M-23 28 Q-14 27 -7 21 M16 24 Q23 27 22 38" stroke="#ce806c" stroke-width="2" opacity=".78"/>
  <path fill="#fcc399" d="M3 47 Q6 37 10 43 Q14 48 6 53 Q3 55 3 51"/>
  <path d="M6 46 Q10 43 8 48 L6 50 M-22 52 l2 1" stroke="#ad5752" stroke-width="1.3"/>
  <path d="M-22 40 Q-17 37 -12 40 M-21 44 Q-19 42 -15 44" stroke="#603040" stroke-width="1.9"/>
  <ellipse cx="-19.5" cy="45" rx="1.3" ry="2" fill="#56273e"/>
  <path fill="#e48278" opacity=".74" d="M-16 48 Q-12 45 -6 47 Q-12 48 -14 52Z"/>
  <path d="M-23 58 Q-17 52 -8 55 Q-4 57 -5 60 Q-13 57 -19 60 L-23 60Z" fill="#a9324a"/>
  <path d="M-22 57 Q-15 52 -8 55" stroke="#fff9e3" stroke-width="2.5"/>
  <path d="M-21 60 Q-14 56 -9 59" stroke="#ff9a90" stroke-width="2.4"/>
  <path d="M-18 65 Q-11 65 -2 60 L2 52" stroke="#c56c58" stroke-width="5.4"/>
  <path d="M-18 64 Q-12 65 -3 59 L1 51" stroke="#fff6da" stroke-width="3.5"/>
  <circle cx="1" cy="51" r="2.8" fill="#fff6da"/>
  <path d="M4 53 Q7 61 15 63" stroke="#995059" stroke-width="1.45"/>
  <path d="M1 52 L13 57 L21 58 M-37 55 H-22" stroke="#7b374b" stroke-width="2.5"/>
  <path d="M1 52 L13 57 L21 58 M-37 55 H-22" stroke="#fff3da" stroke-width="1.2"/>
  <circle cx="1" cy="52" r="1.8" fill="#ac3a50"/>`;


const limbs=`
  <path d="${leg}" fill="url(#chartPaper)"/>
  <path fill="#c06460" opacity=".46" d="M10 216 L2 222 C-1 274 16 268 18 302
    Q22 316 22 319 C15 349 31 365 32 390 L31 410 L40 415
    Q34 400 36 380 C34 357 26 346 32 320 C29 282 14 273 16 218Z"/>
  <path fill="url(#chartPaper)" d="${arm}"/>
  <path d="M46 102 Q41 135 57 155 Q58 173 80 198 L82 215 L87 201
    Q66 166 64 152 L55 114Z" opacity=".41" fill="#cc6b61"/>
  <path d="M105 235 L96 219 M98 242 L89 222 M91 242 L83 223 M99 209 Q96 211 94 218
    M79 197 Q85 199 91 193 M79 201 Q88 201 91 197 M81 213 Q82 207 89 207
    M44 392 L38 398 M40 406 Q43 405 48 406 M31 412 Q36 409 40 413 L44 419
    M47 414 L51 420 M54 414 L59 419 M61 413 L65 417"
    stroke="#a65151" stroke-width="1.15" opacity=".72"/>
  <path d="M70 154 C78 165 80 177 86 188 M42 251Q45 263 41 274
    M33 388 Q33 381 31 374 M51 402L60 408" stroke="#fff6d8" stroke-width="2.5"/>`;

const torso=`
  <path d="${chest}" fill="url(#chartPaper)"/>
  ${pair(`<path d="M13 66 L6 85 L1 92 M34 90 L9 94 L4 97 M1 132 V165 M39 125 L35 137 L32 150
      M37 130 Q24 139 20 146 M35 144 Q29 151 25 163"
      stroke="#c46d62" stroke-width="1.25"/>
    <path fill="#b65755" opacity=".35" d="M32 129 Q18 143 21 157L32 176L38 198 L36 171 L42 116Z"/>`)}
  <path d="M-1 104 L-1 164" stroke="#fff7d7" stroke-width="2.4" />
  <path d="M-2 171 Q0 173 2 170" stroke="#b56456" stroke-width="1.9"/>`;

// A few large, tapered shapes stay legible at the size of a phone icon.
const muscle=`
  <g stroke="#b05751" stroke-width="1.25" fill="url(#fibers)">
    <path d="M-62 115Q-66 85 -43 85Q-36 84 -31 91Q-50 96 -48 120Q-57 112 -62 115Z"/>
    <path d="M-43 99Q-38 87 -15 95Q-3 96 -3 103L-4 120
      Q-5 132 -22 128Q-39 126 -41 115Z"/>
    <path d="M-48 113Q-56 121 -56 136 L-60 149Q-46 144 -44 128Q-42 122 -48 113Z"/>
    <path d="M-61 116Q-65 121 -68 143 L-62 149 Q-54 138 -57 121Z"/>
    <path d="M-71 149 C-67 151 -67 160 -69 165 Q-73 172 -85 193 L-78 163 Q-76 154 -71 149Z"/>
    <path d="M-62 155 C-57 164 -68 177 -79 190 Q-70 173 -66 159Z" fill="url(#pump)"/>
    <path d="M-31 234Q-8 230 -9 246C-11 266 -19 275 -22 294Q-29 266 -31 234Z"/>
    <path d="M-42 231C-51 252 -42 285 -33 292 Q-28 269 -36 234Z"/>
    <path d="M-16 268 Q-26 290 -20 303 C-16 301 -13 281 -16 268Z" fill="url(#pump)"/>
    <path d="M-34 318 Q-40 336 -41 362 L-43 384 C-45 366 -53 330 -39 317Z"/>
    <path d="M-30 319 C-12 327 -27 356 -32 371 Q-36 355 -30 319Z" fill="url(#pump)"/>
  </g>
  <path d="M-8 132 Q-27 128 -24 139 L-22 151 Q-18 171 -10 167 L-5 164 L-5 136Z" fill="url(#pump)"/>
  <path d="M-4 144 Q-11 142 -24 144 M-4 156 L-20 157 M-30 132 L-37 127 M-28 141 L-36 137
    M-37 147 L-28 153 M-54 108 Q-56 102 -49 95 M-34 104 Q-15 100 -7 103 M-32 111 Q-19 113 -9 111
    M-51 122 L-53 136 M-73 156 L-79 177 M-19 243 L-21 272 M-40 242 Q-43 257 -37 275
    M-37 328 L-43 363 M-25 331 Q-24 343 -29 350"
    stroke="#ffe7be" stroke-width="1.4" opacity=".84"/>
  <path d="M-35 298 Q-27 294 -22 299 Q-22 308 -27 312 Q-35 311 -35 298Z"
    fill="#fff5db" stroke="#c56f63" stroke-width="1.3"/>
  <path d="M-83 198 C-84 207 -89 212 -91 221 M-86 199 L-97 220 M-80 202 L-82 224 M-87 207 L-99 204"
    stroke="#ffefd4" stroke-width="1.8"/>`;


// Draw the undersides of the bones in the same ink as the figure.
function bone(d,w=4){
  return `<path d="${d}" stroke="#bc615b" stroke-width="${w+1.6}"/>
    <path d="${d}" stroke="#fff8dd" stroke-width="${w}"/>`;
}
function joint(x,y,r){
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff6d9" stroke="#c36c61" stroke-width="1.2"/>
    <path d="M${x-.68*r} ${y}q0 ${-.59*r} ${.61*r} ${-.62*r}" stroke="#fff" stroke-width="1.5"/>`;
}
const frame=`
  <path d="M1 98 L23 95 Q42 101 39 118 Q36 138 28 145 Q17 130 2 128Z" fill="#db786a"/>
  ${[0,1,2,3,4].map(i=>{
    const k=i*7;
    return bone(`M4 ${100+k-i} Q${28+i} ${90+k} ${34+Math.sin(i)*3} ${106+k}`,3.4)
  }).join('')}
  ${bone('M4 92 Q21 83 33 89 L43 90 M3 96 L3 125',4.7)}
  ${bone('M2 130 L2 160',3.5)}
  ${[0,1,2,3,4].map(i=>bone(`M0 ${131+i*7} h6`,4)).join('')}
  ${bone('M50 99 L60 145',5.6)}${joint(50,99,7.8)}${joint(60,146,5.6)}
  ${bone('M60 154 Q63 167 80 194 M67 153 Q77 168 86 192',3.8)}
  ${joint(62,154,4.7)}${joint(68,154,3)}${bone('M80 195L88 192',5)}
  ${joint(83,201,3.3)}${joint(89,199,3.5)}
  ${bone('M91 204 L101 206 M90 205 L97 217 M86 205 L91 219 M83 206 L86 219 M80 207 L81 219',2.45)}
  ${bone('M20 226 Q25 260 29 294 M24 296L35 295',6.5)}${joint(25,295,4.8)}${joint(33,295,4.8)}
  ${bone('M24 309L36 309 M30 310Q30 325 38 386 L42 388',5.4)}
  ${bone('M39 316 L43 384',2.4)}${joint(29,303,5.1)}
  ${joint(38,390,4.6)}
  ${bone('M38 397L53 407 M37 398L44 407',2.4)}`;
const clothing=`
  <path d="${trunks}" fill="url(#shorts)" stroke="#603046" stroke-width="1.7"/>
  <path d="M-35 181Q0 186 35 181L37 191Q0 196 -37 191Z" fill="#ef8f84"/>
  <path d="M-35 184 Q0 189 35 184" stroke="#ffdfb6" stroke-width="1.6"/>
  <path d="M-36 197 L-42 224 M36 197 L42 224 M-45 227Q-29 232 -4 232 M45 227Q29 232 4 232"
    stroke="#efac95" stroke-width="2.1"/>
  <path d="M-26 196 Q-19 212 0 225Q19 212 26 196 M-1 223 V198" stroke="#52233a" stroke-width="1.8" opacity=".66"/>
  <path d="M-4 193L-8 204 M4 193L6 200" stroke="#ffe6c2" stroke-width="2.4"/>`;
const guide=`
  <ellipse cx="0" cy="422" rx="82" ry="6" fill="#220d19" opacity=".25"/>
  <g fill="none" stroke="#ffdfba" opacity=".35" stroke-width="1.15">
    <path d="M-91 11H-37 M-84 421H84 M-91 11V83 M-91 106V150 M-91 287V421
      M91 11H37 M91 11V83 M91 106V150 M91 287V421"/>
    ${pair(Array.from({length:42},(_,i)=>i<16||i>27?`<path d="M91 ${11+i*10} h-${i%5?3:8}"/>`:'').join(''))}
    <path d="M-87 91H87 M-81 153H81 M-60 215H60 M-86 303H86" stroke-dasharray="3 6" opacity=".7"/>
  </g>`;


// Offset the palate pin slightly so the mouth remains visible between the two leaders.
const parts=[
  ['wide',23,58,'M-19 62 L-4 57 L2 47 L35 43 V72 L-14 73Z',
    'M-19 66 Q-1 67 4 50','M28 49l8 -6 M29 68l9 3'],
  ['quick',86,194,'M51 144 L73 138 L101 193 L106 213 L73 218 L56 172Z',
    'M69 186Q79 188 85 177 M76 204Q88 207 97 194','M94 176l6 -7 M96 185l11 -1'],
  ['stride',36,285,'M-49 228H49L57 386L75 403L78 428H23L11 307L0 263L-11 307L-23 428H-78L-75 403L-57 386Z',
    'M-48 241Q-49 257 -43 284 M48 241Q49 257 43 284',
    'M53 294l8 -4 M54 311l9 2'],
  ['switch',-39,55,'M-51 40H1L-4 57L-19 62L-51 68Z',
    'M-24 54 Q-13 49 -7 54','M-42 43l-9 -4M-48 62l-9 3'],
  ['press',-53,112,'M-26 81L-46 78Q-66 79 -66 116L-78 151L-53 164L-36 127Z',
    'M-61 122Q-68 86 -41 85','M-67 94l-8 -5M-70 106l-12 2'],
  ['layers',-90,212,'M-55 156L-75 151L-96 191L-119 206L-106 250H-75L-69 203Z',
    'M-112 213Q-119 210 -105 202 Q-91 196 -92 190M-74 214Q-73 227 -82 237',
    'M-103 244l-8 6 M-86 250l-1 7']
];
const regions=parts.map(([id,x,y,area,edge,mark])=>`
  <g data-region="${id}">
    <path class="area" d="${area}"/>
    <g pointer-events="none">
      <path class="shine" d="${edge}"/>
      <circle class="pulse" cx="${x}" cy="${y}" r="11"/>
      <g class="measure"><path ${id==='stride'?'class="travel"':''} d="${mark}"/></g>
    </g>
  </g>`).join('');

export function diagram(){
  const art=`<svg class="blueprint" viewBox="0 0 254 440" role="img" aria-label="Human anatomy diagram showing the palate, jaw, arm muscles, wrist, grip and legs"
    fill="none" stroke-linejoin="round" stroke-linecap="round">
    <defs>${defs}</defs>
    <g transform="translate(127 0)">
      ${guide}
      <g class="anatomyPlate">
        <g pointer-events="none">
          <use href="#humanOutline" fill="#58283b" stroke="#58283b" stroke-width="6"/>
          <use href="#humanOutline" fill="#ffeacc" stroke="#ffeacc" stroke-width="3.1"/>
          ${pair(limbs)}${torso}${muscle}${frame}${clothing}${profile}
        </g>
        ${regions}
      </g>
    </g>
  </svg>`;
  return {art,targets:parts.map(([id,x,y])=>[id,x+127,y])};
}
