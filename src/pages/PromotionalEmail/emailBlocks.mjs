const number = (value, fallback, min, max) => value === undefined || value === "" || !Number.isFinite(Number(value)) ? fallback : Math.max(min, Math.min(max, Number(value)));
const color = (value, fallback) => /^#[a-f0-9]{6}$/i.test(value) ? value : fallback;
export const escapeHtml = value => String(value ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
export const validUrl = value => { try { return ["https:", "http:"].includes(new URL(value).protocol); } catch { return false; } };
export function validateBlocks(blocks) {
    if (!blocks.length) return "Add text, an image, or a button to your email";
    for (const [i, block] of blocks.entries()) {
        const prefix = `Section ${i + 1}: `;
        if (block.type === "text" && !block.text?.trim()) return prefix + "write your text or remove this section";
        if (block.type === "images" && (!block.images?.length || block.images.some(image => !validUrl(image.url)))) return prefix + "upload an image or enter a full image URL";
        if (block.type === "images" && block.images.some(image => image.link && !validUrl(image.link))) return prefix + "check the image click destination";
        if (block.type === "button" && (!block.text?.trim() || !validUrl(block.link))) return prefix + "add a button label and full website link";
    }
    return "";
}
export function buildEmailDocument(blocks, bodyOnly = false) {
    const rows = blocks.map(block => {
        const align = ["left","center","right"].includes(block.align) ? block.align : "left";
        const space = Math.max(0, Math.min(64, Number(block.spacing) || 0));
        let content = "";
        if (block.type === "text") content = `<div style="font-family:${block.font === "Georgia" ? "Georgia,serif" : "Arial,Helvetica,sans-serif"};font-size:${number(block.size,16,10,72)}px;line-height:${number(block.lineHeight,1.7,1,3)};font-style:${block.italic ? "italic" : "normal"};text-decoration:${block.underline ? "underline" : "none"};font-weight:${block.bold ? "bold" : "normal"};color:${/^#[a-f0-9]{6}$/i.test(block.color) ? block.color : "#243247"};text-align:${align};">${escapeHtml(block.text).replace(/\n/g,"<br>")}</div>`;
        if (block.type === "button") content = `<a href="${validUrl(block.link) ? escapeHtml(block.link) : "#"}" style="display:inline-block;background:${color(block.buttonColor,"#102050")};color:${color(block.buttonTextColor,"#ffffff")};padding:${number(block.buttonPaddingY,14,0,64)}px ${number(block.buttonPaddingX,24,0,100)}px;border-radius:${number(block.radius,5,0,100)}px;font: bold ${number(block.size,16,10,72)}px Arial;text-decoration:none;">${escapeHtml(block.text)}</a>`;
        if (block.type === "images") {
            const images = block.images || [];
            const columns = Math.max(1,Math.min(3, Number(block.columns) || 1));
            const imageRows = [];
            for (let i=0;i<images.length;i+=columns) {
                const cells = images.slice(i,i+columns).map(image => {
                    const img = `<img src="${validUrl(image.url) ? escapeHtml(image.url) : ""}" alt="${escapeHtml(image.alt)}" width="${Math.round(576 / columns * number(image.width,number(block.width,100,10,100),10,100) / 100)}" style="display:block;border:0;border-radius:${number(block.radius,0,0,100)}px;width:${number(image.width,number(block.width,100,10,100),10,100)}%;max-width:100%;height:${image.height ? number(image.height,200,20,1200) + "px" : "auto"};object-fit:${image.fit === "contain" ? "contain" : "cover"};">`;
                    return `<td class="image-cell" width="${100/columns}%" align="${align}" valign="top" style="padding:${number(block.gap,4,0,40)}px;">${validUrl(image.link) ? `<a href="${escapeHtml(image.link)}">${img}</a>` : img}</td>`;
                });
                while(cells.length < columns) cells.push(`<td class="image-cell" width="${100/columns}%"></td>`);
                imageRows.push(`<tr>${cells.join("")}</tr>`);
            }
            content = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;width:100%;">${imageRows.join("")}</table>`;
        }
        return `<tr><td align="${align}" style="padding:${number(block.paddingTop,space,0,100)}px ${number(block.paddingRight,24,0,100)}px ${number(block.paddingBottom,space,0,100)}px ${number(block.paddingLeft,24,0,100)}px;background:${color(block.background,"#ffffff")};"><table role="presentation" align="${align}" width="${number(block.sectionWidth,100,20,100)}%" cellspacing="0" cellpadding="0" style="width:${number(block.sectionWidth,100,20,100)}%;border:${number(block.borderWidth,0,0,10)}px solid ${color(block.borderColor,"#dce3ed")};"><tr><td align="${align}">${content}</td></tr></table></td></tr>`;
    }).join("");
    if (bodyOnly) return `<style>@media(max-width:480px){.image-cell{display:block!important;width:100%!important;box-sizing:border-box;}}</style><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;">${rows}</table>`;
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>@media(max-width:480px){.image-cell{display:block!important;width:100%!important;box-sizing:border-box;}}</style></head><body style="margin:0;background:#eef1f5;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 8px;"><table role="presentation" width="624" cellspacing="0" cellpadding="0" style="width:100%;max-width:624px;background:#fff;">${rows}<tr><td style="padding:24px;text-align:center;font:12px Arial;color:#64748b;"><a href="{{unsubscribe_url}}" style="color:#64748b;">Unsubscribe</a> from these emails.</td></tr></table></td></tr></table></body></html>`;
}
