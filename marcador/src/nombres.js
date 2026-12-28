/* Nombres que no se admiten en la competición: insultos, contenido sexual o de odio, teléfonos, direcciones web y nombres que hacen pasar por la organización.
   No es perfecto: quien quiera burlarlo podrá, y para eso quien creó el grupo puede expulsar. Ante la duda, se deja pasar.
   Un nombre ya guardado que deje de valer se esconde a los demás; al publicar otra vez, la página pide cambiarlo. */
// se buscan dentro de una palabra; lo de EXC son nombres y palabras corrientes que las contienen
const RAIZ = 'puta hijoput hijaput mierda cabron gilipoll maricon marica subnormal retrasad imbecil idiota sudaca negrata coño malparit violador pederast pedofil asesin terrorist porno pornhub orgasm pajiller masturb hitler himmler goebbels siegheil neonazi fuck nigger nigga bitch whore pussy asshole faggot slut rapist shithead bullshit'.split(' ');
const EXC = /diputad|reputa|computa|disputa|imputa|amputa|deputa|maricarm|mariconch|mariconda|cabroner|therapist|maricast|maricarl|maricamp|maricand/g;
// solo si son la palabra entera
const PALABRA = new Set('puto putos putas putita putito puton putona putones putero putilla polla pollas pollon verga pene tetas teta coñazo follar follador folladora zorra zorras perra bollera travelo moraco moracos culo culos culon culazo semen sexo joder capullo mamon mamona mamada chocho cipote cojones collons merda cabro marico maricona maricones cagon cago nazi nazis heil kkk cunt slut shit cock fag fck fuk rape porn xxx goraeta milonidas admin administrador administradora moderador moderadora soporte oficial'.split(' '));
const CIFRA = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g' }, RARA = { ø: 'o', œ: 'oe', æ: 'ae', ß: 'ss', ð: 'd', þ: 'th', đ: 'd', ł: 'l' };
/* minúsculas y sin tildes, pero con la ñ */
const llana = s => s.normalize('NFC').toLowerCase().replace(/ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'ñ').replace(/[øœæßðþđł]/g, c => RARA[c]);
/* la palabra tal cual y sus disfraces: cifras por letras, sin las cifras de los lados y letras repetidas tres veces o más */
function formas(p) {
  const F = new Set([p, p.replace(/^\d+|\d+$/g, '')]);
  for (const x of [...F]) if (/[a-zñ]/.test(x)) F.add(x.replace(/\d/g, d => CIFRA[d] || d));
  for (const x of [...F]) { F.add(x.replace(/(.)\1{2,}/g, '$1')); F.add(x.replace(/(.)\1{2,}/g, '$1$1')); }
  return [...F].filter(Boolean);
}
const conRaiz = x => { const y = x.replace(EXC, ' '); return RAIZ.some(r => y.includes(r)); };
export function malNombre(s) {
  if (typeof s !== 'string') return true;
  const t = llana(s), P = t.split(/[^a-z0-9ñ]+/).filter(Boolean), junto = P.join('');
  if ((t.match(/\d/g) || []).length > 6 || /1488/.test(junto)) return true;                                   // teléfonos y un código nazi
  if (/www|https?|[a-z0-9ñ]{3}\.(com|net|org|info|app|es|cat|xyz|io)$/.test(t)) return true;                               // direcciones web
  for (const p of P) for (const x of formas(p)) if (PALABRA.has(x) || conRaiz(x)) return true;
  if (P.length > 1) for (const x of formas(junto)) if (PALABRA.has(x) || RAIZ.includes(x) || (P.every(p => p.length < 3) && conRaiz(x))) return true;   // «mari cona», «p u t a»
  return false;
}
