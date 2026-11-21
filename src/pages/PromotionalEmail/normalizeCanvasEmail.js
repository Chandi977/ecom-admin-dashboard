// Convert canvas coordinates into normal-flow email tables. Overlapping objects
// become separate rows, so text growth and smaller inbox widths cannot collide.
export function normalizeCanvasEmail(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.querySelectorAll("[data-design-canvas]").forEach(canvas => {
        const items = Array.from(canvas.children).filter(node => !node.hasAttribute("data-editor-ui") && (node.textContent.trim() || node.querySelector("img,hr,table") || node.matches("img,hr,table"))).map((node, index) => ({
            node, index,
            x: Number(node.dataset.layoutX ?? parseFloat(node.style.left)) || 0,
            y: Number(node.dataset.layoutY ?? parseFloat(node.style.top)) || index * 40,
            width: Math.min(572, Number(node.dataset.layoutWidth ?? parseFloat(node.style.width)) || 572),
            height: Number(node.dataset.layoutHeight) || 40,
        })).sort((a,b) => a.y-b.y || a.x-b.x);
        const rows = [];
        items.forEach(item => {
            const previous = rows[rows.length-1];
            const sameLine = previous && Math.abs(item.y-previous[0].y) <= Math.min(24,previous[0].height/2) && previous.every(other => item.x >= other.x+other.width-2 || other.x >= item.x+item.width-2);
            if(sameLine) previous.push(item); else rows.push([item]);
        });
        const table = doc.createElement("table");
        table.setAttribute("role","presentation"); table.setAttribute("width","100%"); table.setAttribute("cellpadding","0"); table.setAttribute("cellspacing","0");
        table.style.cssText="width:100%;table-layout:fixed;border-collapse:collapse;";
        rows.forEach(row => {
            const outerCell = table.insertRow().insertCell(); outerCell.style.cssText="padding:0 0 12px;vertical-align:top;";
            const line = doc.createElement("table"); line.setAttribute("role","presentation"); line.setAttribute("width","100%"); line.setAttribute("cellpadding","0"); line.setAttribute("cellspacing","0"); line.style.cssText="width:100%;table-layout:fixed;border-collapse:collapse;";
            const tr = line.insertRow(); let cursor=0;
            row.sort((a,b)=>a.x-b.x).forEach(item => {
                const gap = Math.max(0,item.x-cursor);
                if(gap>1) { const spacer=tr.insertCell(); spacer.setAttribute("width",`${gap/572*100}%`); spacer.style.fontSize="0"; spacer.innerHTML="&nbsp;"; }
                const td=tr.insertCell(); td.setAttribute("valign","top"); td.setAttribute("width",`${Math.min(item.width,572-item.x)/572*100}%`);
                td.style.cssText="vertical-align:top;overflow-wrap:anywhere;";
                const node=item.node;
                [node,...node.querySelectorAll("*")].forEach(child => {
                    child.style.removeProperty("position"); child.style.removeProperty("left"); child.style.removeProperty("top"); child.style.removeProperty("right"); child.style.removeProperty("bottom"); child.style.removeProperty("transform");
                    Array.from(child.attributes).filter(attribute=>attribute.name.startsWith("data-layout")).forEach(attribute=>child.removeAttribute(attribute.name));
                });
                node.style.maxWidth="100%"; node.style.boxSizing="border-box";
                node.querySelectorAll("img").forEach(img=>{img.style.maxWidth="100%";img.style.height="auto";});
                if(node.tagName==="IMG") {node.style.height="auto";node.style.display="block";}
                td.appendChild(node); cursor=item.x+item.width;
            });
            if(cursor<571) {const spacer=tr.insertCell();spacer.setAttribute("width",`${(572-cursor)/572*100}%`);spacer.innerHTML="&nbsp;";}
            outerCell.appendChild(line);
        });
        canvas.replaceWith(table);
    });
    return "<!doctype html>"+doc.documentElement.outerHTML;
}
