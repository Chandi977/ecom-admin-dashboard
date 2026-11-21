import { escapeHtml, validUrl } from './emailBlocks.mjs';

export function imageRowHtml(images, requestedColumns = 2, requestedGap = 8, requestedAlignment = 'center') {
    const columns = Math.min(Math.max(1, images.length), Math.max(1, Math.floor(Number(requestedColumns) || 1)));
    const gap = Math.max(0, Math.min(40, Number(requestedGap) || 0));
    const align = ['left', 'center', 'right'].includes(requestedAlignment) ? requestedAlignment : 'center';
    const rows = [];
    for (let i = 0; i < images.length; i += columns) {
        const cells = images.slice(i, i + columns).map(image => {
            const img = `<img src="${validUrl(image.src) ? escapeHtml(image.src) : ''}" alt="${escapeHtml(image.alt)}" width="${Math.max(10, Math.floor(560 / columns - gap))}" style="display:block;width:100%;max-width:100%;height:auto;border:0;">`;
            return `<td width="${100 / columns}%" align="${align}" valign="middle" style="width:${100 / columns}%;padding:${gap / 2}px;">${validUrl(image.href) ? `<a href="${escapeHtml(image.href)}" style="display:block;text-decoration:none;">${img}</a>` : img}</td>`;
        });
        while (cells.length < columns) cells.push(`<td width="${100 / columns}%" style="width:${100 / columns}%;"></td>`);
        rows.push(`<tr>${cells.join('')}</tr>`);
    }
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;table-layout:fixed;border-collapse:collapse;"><tbody>${rows.join('')}</tbody></table>`;
}
