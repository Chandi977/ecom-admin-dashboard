import "../../utils/browserBuffer";
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { createPortal } from "react-dom";
import grapesjs from "grapesjs";
import newsletter from "grapesjs-preset-newsletter";
import "grapesjs/dist/css/grapes.min.css";
import { toast } from "react-toastify";
import { productService } from "../../services/productService";
import { validUrl } from "./emailBlocks.mjs";
import "./EmailDesigner.css";

const EMPTY_EMAIL = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;"><tbody><tr><td style="padding:0;vertical-align:top;"></td></tr></tbody></table>';

const EmailDesigner = forwardRef(function EmailDesigner({ html, project, revision, onChange, onBusy, canWrite }, ref) {
    const host = useRef(null), editorRef = useRef(null), callbacks = useRef({ onChange, onBusy });
    const blocks = useRef(null), styles = useRef(null), settings = useRef(null), layers = useRef(null);
    const timer = useRef(null), loading = useRef(true), mounted = useRef(true);
    const [tab, setTab] = useState("blocks"), [ready, setReady] = useState(false);
    const [uploadStatus, setUploadStatus] = useState(null);
    const [uploadContainer, setUploadContainer] = useState(null);
    const uploading = useRef(false);
    const assetTarget = useRef(null);
    const [selectedImage, setSelectedImage] = useState(false);
    const [rowColumns, setRowColumns] = useState(2);
    const columnsRef = useRef(2); columnsRef.current = rowColumns;
    const addRow = (editor, count = columnsRef.current) => {
        const cells = Array.from({length: count}, () => `<td width="${100/count}%" valign="top" style="width:${100/count}%;padding:4px;vertical-align:top;"></td>`).join("");
        const row = editor.getWrapper().append(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;table-layout:fixed;border-collapse:collapse;"><tbody><tr>${cells}</tr></tbody></table>`)[0];
        editor.select(row.find("td")[0]);
        return row.find("td");
    };
    const selectedCell = editor => {
        let component=editor.getSelected();
        while(component && component.get("tagName") !== "td") component=component.parent();
        return component || addRow(editor,1)[0];
    };
    const addText = () => {
        const editor=editorRef.current;
        const text=selectedCell(editor).append({type:"text",content:"Double-click to edit your text",style:{"font-family":"Arial,Helvetica,sans-serif","font-size":"16px","line-height":"1.6",color:"#243247"}})[0];
        editor.select(text); setTab("styles");
    };
    const addImageRows = (editor, assets) => {
        for(let i=0;i<assets.length;i+=columnsRef.current) {
            const cells=addRow(editor,Math.min(columnsRef.current,assets.length-i));
            assets.slice(i,i+columnsRef.current).forEach((asset,index) => cells[index].append({type:"image",attributes:{src:asset.getSrc(),alt:asset.get("name") || "Image"},style:{width:"100%","max-width":"100%",height:"auto",display:"block"}}));
        }
    };
    callbacks.current = { onChange, onBusy };
    const placeAsset = (editor, asset) => {
        const selected = editor.getSelected();
        const target = assetTarget.current;
        if(target?.is("image") && target.parent()) { target.set("src",asset.getSrc()); target.addAttributes({src:asset.getSrc(),alt:asset.get("name") || "Image"}); return; }
        let container = selected;
        while(container && container.get("tagName") !== "td") container = container.parent();
        if(!container) container = editor.getWrapper().find("td")[0];
        if(!container) container = editor.getWrapper().append('<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:4px;"></td></tr></table>')[0].find("td")[0];
        const image = container.append({ type: "image", attributes: { src: asset.getSrc(), alt: asset.get("name") || "Image" }, style: { width: "100%", "max-width": "100%", height: "auto", display: "block" } })[0];
        editor.select(image);
    };
    const openImages = (replace = false) => {
        const editor = editorRef.current;
        assetTarget.current = replace ? editor.getSelected() : null;
        editor.AssetManager.open({ target: replace ? editor.getSelected() : null, select: asset => { placeAsset(editor,asset); editor.AssetManager.close(); } });
    };
    const snapshot = () => {
        const editor = editorRef.current;
        if (!editor || loading.current) return null;
        const inlined = editor.runCommand("gjs-get-inlined-html");
        if (typeof inlined !== "string") throw new Error("The email designer could not export HTML");
        return { html: inlined, project: editor.getProjectData() };
    };
    useImperativeHandle(ref, () => ({ flush: snapshot }), []); // editor lives in a ref

    useEffect(() => {
        mounted.current = true;
        const editor = grapesjs.init({
            container: host.current, height: "720px", width: "100%", fromElement: false,
            storageManager: false, noticeOnUnload: false, avoidInlineStyle: false,
            allowScripts: false,
            canvasCss: 'body{font-family:Arial,sans-serif;} [data-gjs-type="cell"]:empty,td:empty{height:90px;min-height:90px;} td{outline:1px dashed #cbd5e1;outline-offset:-1px;} img{max-width:100%;}', 
            parser: { optionsHtml: { allowScripts: false, allowUnsafeAttr: false, allowUnsafeAttrValue: false } },
            plugins: [newsletter],
            pluginsOpts: {
                [newsletter]: {
                    useCustomTheme: false, showBlocksOnLoad: false, showStylesOnChange: false,
                    updateStyleManager: false, inlineCss: true,
                    blocks: ["sect100", "sect50", "sect30", "sect37", "text", "text-sect", "image", "button", "divider", "quote", "link"],
                    cellStyle: { padding: "4px", margin: "0", "vertical-align": "top" },
                    block: id => id === "text" ? { content: { type: "text", content: "Write your message", style: { padding: "0", margin: "0", "font-family": "Arial,Helvetica,sans-serif", "font-size": "16px", "line-height": "1.6" } } } : {},
                    tableStyle: { width: "100%", margin: "0", padding: "0", "border-collapse": "collapse" },
                },
            },
            panels: { defaults: [] },
            blockManager: { appendTo: blocks.current },
            selectorManager: { appendTo: styles.current, componentFirst: true },
            styleManager: {
                appendTo: styles.current,
                sectors: [
                    { name: "Size & spacing", open: true, buildProps: ["width", "max-width", "height", "padding", "margin"] },
                    { name: "Text", open: true, buildProps: ["font-family", "font-size", "font-weight", "font-style", "color", "line-height", "letter-spacing", "text-align", "text-decoration"] },
                    { name: "Background & border", open: false, buildProps: ["background-color", "border", "border-radius"] },
                ],
            },
            traitManager: { appendTo: settings.current },
            layerManager: { appendTo: layers.current },
            deviceManager: { devices: [{ id: "email", name: "Email", width: "572px" }, { id: "mobile", name: "Mobile", width: "375px" }] },
            assetManager: {
                upload: false, disableUpload: false, multiUpload: true, autoAdd: false, embedAsBase64: false,
                handleAdd: url => {
                    if(!validUrl(url)) { toast.warn("Enter a full https:// image address, or use Click to upload to choose a file"); return; }
                    const asset = editor.AssetManager.add({ src: url, type: "image", name: "Image" });
                    placeAsset(editor, asset);
                    editor.AssetManager.close();
                },
                uploadFile: async event => {
                    const files = Array.from(event.dataTransfer?.files || event.target?.files || []);
                    if(!files.length || uploading.current) return;
                    uploading.current = true;
                    const uploaded = [];
                    let failed = 0;
                    const fileInput = event.target?.type === "file" ? event.target : null;
                    if(fileInput) fileInput.disabled = true;
                    const uploader = editor.Modal.getContentEl()?.querySelector(".gjs-am-file-uploader");
                    if(uploader) { const status = document.createElement("div"); uploader.appendChild(status); setUploadContainer(status); }
                    setUploadStatus({ phase: "uploading", message: `Preparing ${files.length} image(s)...`, progress: 0 });
                    callbacks.current.onBusy(true);
                    try {
                        for (const [index,file] of files.entries()) {
                            if(!mounted.current) break;
                            setUploadStatus({ phase: "uploading", message: `Uploading ${index+1} of ${files.length}: ${file.name}`, progress: 0 });
                            if (!["image/jpeg", "image/png", "image/gif", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
                                failed++; toast.warn(`${file.name}: use JPG, PNG, GIF or WebP up to 10 MB`); continue;
                            }
                            try {
                                const result = await productService.uploadImage(file, progress => {
                                    if(mounted.current) setUploadStatus({ phase: "uploading", message: `${progress >= 100 ? "Processing" : "Uploading"} ${index+1} of ${files.length}: ${file.name}`, progress });
                                }, { purpose: "marketing-email" });
                                if (!validUrl(result?.url)) throw new Error("Upload did not return an image URL");
                                if (mounted.current) {
                                    const asset = editor.AssetManager.add({ src: result.url, name: file.name, type: "image" });
                                    uploaded.push(asset);
                                    if(files.length === 1) { placeAsset(editor, asset); assetTarget.current = null; }
                                }
                            } catch (error) { failed++; toast.error(error?.response?.data?.message || error.message || "Image upload failed"); }
                        }
                        if(mounted.current && uploaded.length > 1) { addImageRows(editor,uploaded); editor.AssetManager.close(); }
                    } finally {
                        uploading.current = false;
                        if(fileInput) { fileInput.disabled = false; fileInput.value = ""; }
                        if(mounted.current) {
                            callbacks.current.onBusy(false);
                            setUploadStatus({ phase: failed ? "error" : "success", message: `${uploaded.length} image(s) uploaded${failed ? `; ${failed} failed or skipped. Please retry those files.` : " successfully. Select an image from the library to use it."}`, progress: 100 });
                        }
                    }
                },
            },
            canvas: { styles: [] },
        });
        editorRef.current = editor;
        // Native image-block drops open the asset dialog without our toolbar.
        // Capture that dialog's target, never a picture from a previous opening.
        editor.on("command:run:before:open-assets", ({ options }) => { assetTarget.current = options.target || null; });
        editor.on("asset:close", () => { assetTarget.current = null; });

        // The newsletter preset registers default panels; our compact toolbar owns navigation.
        editor.Panels.getPanels().reset([]);
        editor.on("load", () => {
            if (project?.pages) editor.loadProjectData(project);
            else editor.setComponents(html?.trim() && html !== "<p><br></p>" ? html : EMPTY_EMAIL);
            editor.setDevice("email");
            editor.runCommand("sw-visibility");
            loading.current = false;
            editor.UndoManager.clear();
            setReady(true);
            const result = snapshot(); if (result) callbacks.current.onChange(result);
        });
        editor.on("component:selected", component => {
            setSelectedImage(!!component?.is("image"));
            if (!component) return;
            setTab(current => current === "blocks" ? current : component.is("image") || component.is("link") ? "settings" : "styles");
        });
        editor.on("update", () => {
            if (loading.current) return;
            clearTimeout(timer.current);
            timer.current = setTimeout(() => {
                try { const result = snapshot(); if (result) callbacks.current.onChange(result); }
                catch (error) { toast.error(error.message); }
            }, 250);
        });
        return () => {
            mounted.current = false; clearTimeout(timer.current); loading.current = true;
            editor.destroy(); editorRef.current = null;
        };
    }, [revision]); // Reload only when opening/importing a design, never on each keystroke.

    const action = (command) => editorRef.current?.runCommand(command);
    const uploadNotice = uploadStatus && <div className={`email-upload-status email-upload-${uploadStatus.phase}`} role="status" aria-live="polite">
        <i aria-hidden="true" className={uploadStatus.phase === "uploading" ? "pi pi-spin pi-spinner" : uploadStatus.phase === "success" ? "pi pi-check-circle" : "pi pi-exclamation-circle"} />
        <span>{uploadStatus.message}</span>
        {uploadStatus.phase === "uploading" ? <progress aria-label="Current image upload progress" max="100" value={uploadStatus.progress} /> : <button type="button" aria-label="Dismiss upload status" onClick={()=>setUploadStatus(null)}><i aria-hidden="true" className="pi pi-times" /></button>}
    </div>;
    return <section className="email-designer" aria-label="Email layout designer">
        <div className="email-designer-toolbar">
            <button type="button" title="Undo" aria-label="Undo" disabled={!ready || !canWrite} onClick={() => action("core:undo")}><i aria-hidden="true" className="pi pi-undo" /></button>
            <button type="button" title="Redo" aria-label="Redo" disabled={!ready || !canWrite} onClick={() => action("core:redo")}><i aria-hidden="true" className="pi pi-refresh" /></button>
            <button type="button" disabled={!ready} onClick={() => setTab("blocks")}><i aria-hidden="true" className="pi pi-plus" /> Add content</button>
            <label style={{fontSize:12}}>Columns <select aria-label="New row columns" value={rowColumns} onChange={event=>setRowColumns(Number(event.target.value))}>{[1,2,3,4,5,6].map(n=><option key={n}>{n}</option>)}</select></label>
            <button type="button" disabled={!ready || !canWrite} onClick={()=>{addRow(editorRef.current);setTab("blocks");}}><i aria-hidden="true" className="pi pi-table" /> Add row</button>
            <button type="button" disabled={!ready || !canWrite} onClick={addText}><i aria-hidden="true" className="pi pi-pencil" /> Add text</button>
            <button type="button" disabled={!ready || !canWrite} onClick={() => openImages(false)}><i aria-hidden="true" className="pi pi-image" /> Add image</button>
            {selectedImage && <button type="button" disabled={!ready || !canWrite} onClick={() => openImages(true)}><i aria-hidden="true" className="pi pi-refresh" /> Replace image</button>}
            <button type="button" disabled={!ready} onClick={() => setTab("layers")}><i aria-hidden="true" className="pi pi-list" /> Structure</button>
            <select aria-label="Designer device width" onChange={event => editorRef.current?.setDevice(event.target.value)}><option value="email">Email width</option><option value="mobile">Mobile width</option></select>
        </div>
        {uploadContainer?.isConnected ? createPortal(uploadNotice,uploadContainer) : uploadNotice}
        <details className="email-designer-guide"><summary>How to add and arrange content</summary><p className="email-designer-hint">Choose columns and Add row. Click a column, then Add text or Add image. Multiple uploads create image rows. Drag the four-arrow handle to move content between columns.</p></details>
        <div className="email-designer-workspace" style={!canWrite ? { pointerEvents: "none", opacity: 0.7 } : undefined}>
            <div ref={host} className="email-designer-host" />
            <aside className="email-designer-sidebar">
                <div className="email-designer-tabs" role="tablist" aria-label="Design properties">{[["blocks", "Content"], ["styles", "Style"], ["settings", "Links"], ["layers", "Layers"]].map(([key, label]) => <button type="button" key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>)}</div>
                <div ref={blocks} hidden={tab !== "blocks"} />
                <div ref={styles} hidden={tab !== "styles"} />
                <div hidden={tab !== "settings"}><p className="email-designer-hint">Select a picture to set its address and description. Select a button or link to set its destination.</p><div ref={settings} /></div>
                <div ref={layers} hidden={tab !== "layers"} />
            </aside>
        </div>
    </section>;
});

export default EmailDesigner;
