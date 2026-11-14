// PromptPay QR payload builder (EMVCo merchant-presented QR, Thai scheme AID A000000677010111)
// target: 10-digit phone (0XXXXXXXXX / 66XXXXXXXXX), 13-digit national ID, or 15-digit e-wallet
function tlv(id, value) {
  return id + String(value.length).padStart(2, '0') + value;
}

function crc16(payload) {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Returns the EMVCo payload string for a PromptPay target + amount (THB), or null if invalid. */
export function promptPayPayload(target, amount = null) {
  const t = String(target || '').replace(/[\s-]/g, '');
  if (!/^\d{10,15}$/.test(t)) return null;

  let sub;
  if (/^0\d{9}$/.test(t)) sub = tlv('01', '0066' + t.slice(1)); // phone with leading 0
  else if (/^66\d{9}$/.test(t)) sub = tlv('01', '00' + t); // phone with country code
  else if (/^\d{13}$/.test(t)) sub = tlv('02', t); // national ID
  else if (/^\d{15}$/.test(t)) sub = tlv('03', t); // e-wallet
  else return null;

  const merchant = tlv('29', tlv('00', 'A000000677010111') + sub);
  let p = tlv('00', '01') + tlv('01', amount ? '12' : '11') + merchant + tlv('53', '764');
  if (amount) {
    const a = Number(amount);
    if (!isFinite(a) || a <= 0) return null;
    p += tlv('54', a.toFixed(2));
  }
  p += tlv('58', 'TH');
  return p + '6304' + crc16(p + '6304');
}
