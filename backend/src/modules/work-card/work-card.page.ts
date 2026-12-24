import type { WorkCardFacts } from "./work-card.service";

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const escape = (value: string) =>
  value.replace(/[&<>"']/g, (character) => ESCAPES[character]!);
const bangla = (value: string | number) =>
  String(value).replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]!);

const STYLE = `
:root{color-scheme:light}*{box-sizing:border-box}
body{margin:0;background:#e6f4ec;color:#10241a;font:18px/1.55 'Hind Siliguri','Noto Sans Bengali',system-ui,sans-serif}
main{max-width:460px;margin:0 auto;background:#fff;min-height:100vh;padding:20px;display:grid;gap:16px;align-content:start}
header{color:#076943;font-weight:700;font-size:24px}h1{font-size:26px;line-height:1.3;margin:0;overflow-wrap:anywhere}p{margin:0}
.ok{background:#e6f4ec;color:#04583a;border-radius:12px;padding:12px 14px;font-weight:600}
.who{display:flex;gap:14px;align-items:center}.who img{width:84px;height:96px;object-fit:cover;border-radius:12px;flex:none}
dl{margin:0}dl div{display:flex;justify-content:space-between;gap:16px;border-bottom:1px solid #d9e5de;padding:9px 0}dd{margin:0;font-weight:600;text-align:right}
.pics{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.pics img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;display:block}
a{background:#076943;color:#fff;border-radius:12px;text-align:center;padding:13px;font-weight:600;text-decoration:none}a:focus-visible{outline:3px solid #d95f00;outline-offset:2px}
small{color:#4b6055;font-size:15px}`;

const page = (title: string, body: string) => `<!DOCTYPE html>
<html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><style>${STYLE}</style></head>
<body><main><header>KAAJ</header>${body}</main></body></html>`;

export function cardPage(card: WorkCardFacts, siteUrl: string | null): string {
  const name = escape(card.displayName);
  const about = [card.work?.nameBn, card.area?.nameBn]
    .filter((item): item is string => Boolean(item))
    .map(escape)
    .join(", ");
  const row = (label: string, value: string) =>
    `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  return page(
    `${name} | KAAJ`,
    `<p class="ok">✓ কার্ডটি আসল এবং চালু আছে</p>
<div class="who">${card.photoUrl ? `<img src="${escape(card.photoUrl)}" alt="${name}">` : ""}<div><h1>${name}</h1><p>${about}</p></div></div>
<dl>${row("NID ও সেলফি", "KAAJ দেখেছে")}${row("শেষ করা কাজ", bangla(card.completedJobs))}${row(
      "রেটিং",
      card.rating
        ? `★ ${bangla(card.rating)} (${bangla(card.ratingCount)})`
        : "এখনো নেই",
    )}${card.certificates
      .map((item) => row("সার্টিফিকেট", escape(item.nameBn)))
      .join("")}</dl>
${
  card.workPhotoUrls.length
    ? `<div class="pics">${card.workPhotoUrls
        .map(
          (url, index) =>
            `<img src="${escape(url)}" alt="কাজের ছবি ${bangla(index + 1)}" loading="lazy">`,
        )
        .join("")}</div>`
    : ""
}
${siteUrl ? `<a href="${escape(siteUrl)}">KAAJ-এ ডাকুন</a>` : ""}
<small>KAAJ পরিচয়পত্র মিলিয়ে দেখে, কাজের মানের গ্যারান্টি দেয় না।</small>`,
  );
}

const MESSAGES = {
  closed: {
    title: "কার্ডটি চালু নেই",
    text: "কর্মী কার্ডটি বন্ধ করেছেন, বা লিংকটি ভুল। তাঁর কাছে নতুন কার্ড দেখতে চান।",
  },
  busy: {
    title: "একটু পরে আবার দেখুন",
    text: "এই মুহূর্তে অনেকবার খোলা হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।",
  },
};

export function messagePage(kind: keyof typeof MESSAGES): string {
  const { title, text } = MESSAGES[kind];
  return page(`${title} | KAAJ`, `<h1>${title}</h1><p>${text}</p>`);
}
