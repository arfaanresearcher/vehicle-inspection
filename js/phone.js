// Phone numbers: country codes, joining a code and a local number, and WhatsApp-ready digits.
export const CC = [['+971', 'UAE'], ['+966', 'KSA'], ['+974', 'QA'], ['+965', 'KW'], ['+973', 'BH'], ['+968', 'OM'], ['+962', 'JO'], ['+20', 'EG'], ['+961', 'LB'], ['+91', 'IN'], ['+92', 'PK'], ['+63', 'PH'], ['+880', 'BD'], ['+94', 'LK'], ['+977', 'NP'], ['+44', 'UK'], ['+1', 'US']];
export const ccOpts = sel => CC.map(([c, n]) => `<option value="${c}"${c === sel ? ' selected' : ''}>${n} ${c}</option>`).join('');
// +CC NUMBER, dropping a leading 0; numbers typed with + or 00 are kept as they are.
export const joinPhone = (cc, n) => { n = String(n || '').trim(); if (!n) return ''; if (/^(\+|00)/.test(n)) return '+' + n.replace(/^00/, '').replace(/[^\d]/g, ''); return (cc || '+971') + ' ' + n.replace(/\D/g, '').replace(/^0+/, ''); };
export const splitPhone = v => { v = String(v || ''); const c = CC.map(x => x[0]).sort((a, b) => b.length - a.length).find(x => v.startsWith(x)); return c ? [c, v.slice(c.length).trim()] : ['+971', v]; };
// Digits for wa.me links.
export function waNum(p, cc) { const raw = String(p || '').trim(); let d = raw.replace(/\D/g, ''); if (raw.startsWith('+')) return d; if (d.startsWith('00')) return d.slice(2); if (cc) return cc.replace(/\D/g, '') + d.replace(/^0+/, ''); if (d.length === 10 && d.startsWith('05')) d = '971' + d.slice(1); return d; }
