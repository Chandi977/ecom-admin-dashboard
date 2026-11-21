import React, { lazy, Suspense, useEffect, useState, useCallback, useRef } from "react";
import { TabView, TabPanel } from "primereact/tabview";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { Button } from "primereact/button";
import { InputText } from "primereact/inputtext";
import { Dropdown } from "primereact/dropdown";
import { Checkbox } from "primereact/checkbox";
import { Tag } from "primereact/tag";
import { confirmDialog, ConfirmDialog } from "primereact/confirmdialog";
import { useDispatch } from "react-redux";
import { toast } from "react-toastify";
import moment from "moment";

import { handleGetRequest } from "../../services/GetTemplate";
import { handlePostRequest } from "../../services/PostTemplate";
import { handlePatchRequest } from "../../services/PatchTemplate";
import { handleDeleteRequest } from "../../services/DeleteTemplate";
import { readTabularFileAsText } from "../../utils/readTabularFile";
import { exportJsonToExcel } from "../../utils/exportToExcel";
import { can } from "../../rbac/permissions";
import PromoEmailPreview from "./PromoEmailPreview";
const EmailDesigner = lazy(() => import("./EmailDesigner"));
import { normalizeCanvasEmail } from "./normalizeCanvasEmail";
import { buildEmailDocument } from "./emailBlocks.mjs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The four contact pools a promo can target. `key` matches the backend
// MarketingAudience union.
const AUDIENCE_META = [
    { key: "customers", label: "Registered customers", hint: "People with a store account" },
    { key: "subscribers", label: "Newsletter subscribers", hint: "Footer sign-ups + imported emails" },
    { key: "contacts", label: "Contact enquiries", hint: "Submitted the contact form" },
    { key: "leads", label: "CRM leads", hint: "Leads captured in the CRM" },
];

const STATUS_FILTER_OPTIONS = [
    { label: "All statuses", value: "" },
    { label: "Subscribed", value: "subscribed" },
    { label: "Unsubscribed", value: "unsubscribed" },
];

const PAGE_CSS = `
.promo-page{width:100%;--promo-navy:#102050;--promo-border:#dce3ed;}
.promo-page .card{border:1px solid var(--promo-border);box-shadow:none;}
.promo-page h4{font-size:21px;color:var(--promo-navy);}
.promo-section-title{font-size:15px;color:var(--promo-navy);border-bottom:1px solid #dce3ed;padding-bottom:6px;margin:14px 0 10px;}
.promo-page button:focus-visible{outline:3px solid #4478c5;outline-offset:3px;}
@media(max-width:600px){.promo-page .card{padding:12px;}}

.promo-grid{display:grid;grid-template-columns:minmax(0,var(--editor-width,55%)) 16px minmax(0,1fr);gap:0;align-items:start;}
.promo-grid>div{min-width:0;}
.promo-divider{align-self:stretch;position:relative;cursor:col-resize;touch-action:none;min-height:160px;border:0;background:transparent;padding:0;}
.promo-divider:before{content:"";position:absolute;top:0;bottom:0;left:7px;width:2px;background:#dce3ed;}
.promo-divider:after{content:"";position:absolute;top:260px;left:4px;width:8px;height:48px;border-radius:5px;background:#94a3b8;}
.promo-divider:hover:after,.promo-divider:focus-visible:after{background:#2563eb;}
.promo-grid.is-resizing{user-select:none;}
.promo-grid.is-resizing iframe{pointer-events:none!important;}
@media(max-width:900px){.promo-grid{grid-template-columns:minmax(0,1fr);gap:24px;}.promo-divider{display:none;}}
.promo-field{margin-bottom:10px;}
.promo-message-fields{display:grid;grid-template-columns:1fr 1fr;gap:12px;}
.promo-message-fields .p-inputtext{padding:8px 10px;font-size:13px;}
.promo-page .p-tabview .p-tabview-nav li .p-tabview-nav-link{padding:10px 14px;font-size:13px;}
.promo-page .p-tabview .p-tabview-panels{padding:12px 0;}
.promo-page .promo-field>.p-button,.promo-page .promo-field [aria-label="Email layout"] .p-button,.promo-page .promo-toolbar>.p-button{padding:7px 10px;font-size:12px;}
@container(max-width:540px){.promo-message-fields{grid-template-columns:1fr;gap:0;}}
.promo-grid>div:first-child{container-type:inline-size;}
.promo-field label{display:block;font-weight:600;color:#334155;margin-bottom:.35rem;font-size:.9rem;}
.promo-field small{color:#94a3b8;}
.promo-audience{display:flex;flex-direction:column;gap:.55rem;border:1px solid #e5e9f2;border-radius:12px;padding:1rem;}
.promo-audience-row{display:flex;align-items:flex-start;gap:.6rem;}
.promo-audience-row .p-checkbox{margin-top:.15rem;}
.promo-audience-main{display:flex;flex-direction:column;min-width:0;}
.promo-audience-name{font-weight:600;color:#1f2937;}
.promo-audience-hint{color:#94a3b8;font-size:.78rem;}
.promo-audience-count{margin-left:auto;font-weight:700;color:#475569;white-space:nowrap;}
.promo-total{display:flex;align-items:center;justify-content:space-between;margin-top:.4rem;padding:.75rem 1rem;background:#f0f6ff;border:1px solid #d6e4ff;border-radius:12px;font-weight:600;color:#1d4ed8;}
.promo-preview-wrap{width:100%;position:sticky;top:16px;}
.promo-toolbar{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin-bottom:8px;}
.promo-toolbar .p-inputtext{min-width:220px;}
.promo-hint-line{color:#64748b;font-size:.85rem;margin:.25rem 0 1rem;}
/* Dense compose controls keep the editing canvas near the top. */
.promo-page .card{padding:12px 14px;}
.promo-page h4{font-size:18px;line-height:1.2;}
.promo-page .p-tabview .p-tabview-nav li .p-tabview-nav-link{padding:7px 10px;font-size:12px;}
.promo-page .p-tabview .p-tabview-panels{padding:8px 0;}
.promo-field{margin-bottom:6px;}
.promo-field label{font-size:12px;margin-bottom:3px;}
.promo-message-fields{gap:8px;}
.promo-message-fields .p-inputtext{padding:6px 8px;font-size:12px;}
.promo-page .promo-field>.p-button,.promo-page .promo-field [aria-label="Email layout"] .p-button,.promo-page .promo-toolbar>.p-button{padding:5px 8px;font-size:11px;}
.promo-toolbar{gap:5px;margin-bottom:5px;}
.promo-hint-line{font-size:11px;margin:2px 0 5px;}
.promo-section-title{font-size:14px;margin:10px 0 7px;padding-bottom:4px;}

.promo-compose-controls{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:5px 12px;margin:2px 0 6px;}
.promo-compose-controls .promo-layout-control{display:flex;align-items:center;gap:8px;margin:0;}
.promo-compose-controls .promo-layout-control>label{margin:0;white-space:nowrap;}
.promo-compose-controls .promo-editor-actions{margin:0;gap:5px;}
@container(max-width:480px){.promo-compose-controls{justify-content:flex-start;}}

`;

function PromotionalEmail({ embedded = false }) {
    const dispatch = useDispatch();
    const mounted = useRef(true);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    // Sending / testing a campaign and managing subscribers need marketing:write;
    // even looking at the audience, subscribers and history needs marketing:read.
    const canWrite = can("marketing:write");
    const canRead = can("marketing:read") || canWrite;
    const [activeTab, setActiveTab] = useState(0);
    const splitRef = useRef(null);
    const [editorWidth, setEditorWidth] = useState(55);
    const [resizingPanels, setResizingPanels] = useState(false);
    const clampPanel = value => Math.max(30, Math.min(75, value));
    const resizePanels = event => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        setResizingPanels(true);
    };
    const movePanels = event => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const rect = splitRef.current.getBoundingClientRect();
        setEditorWidth(clampPanel((event.clientX - rect.left) / (rect.width - 16) * 100));
    };
    const stopPanelResize = event => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        setResizingPanels(false);
    };


    /* ------------------------------- Compose ------------------------------- */
    const [subject, setSubject] = useState("");
    const [previewText, setPreviewText] = useState("");
    const [documentHtml, setDocumentHtml] = useState("<p><br></p>");
    const [layoutMode, setLayoutMode] = useState("branded");
    const [designerProject, setDesignerProject] = useState(null);
    const [designerRevision, setDesignerRevision] = useState(0);
    const designerRef = useRef(null);
    const handleDesignChange = useCallback(({ html, project }) => { setDocumentHtml(html); setDesignerProject(project); }, []);
    const [uploadingImage, setUploadingImage] = useState(false);
    const [sourceHtml, setSourceHtml] = useState(null);
    const rawHtml = sourceHtml ?? documentHtml;
    const parsedEmail = new DOMParser().parseFromString(normalizeCanvasEmail(rawHtml), "text/html");
    const emailHtml = layoutMode === "branded" ? Array.from(parsedEmail.head.querySelectorAll("style")).map(node => node.outerHTML).join("") + parsedEmail.body.innerHTML : "<!doctype html>" + parsedEmail.documentElement.outerHTML;
    const openSource = () => {
        const snapshot = designerRef.current?.flush();
        if(snapshot) handleDesignChange(snapshot);
        const content = buildContent();
        setSourceHtml(content.html || content.body);
    };
    const openVisual = () => { setDocumentHtml(sourceHtml ?? documentHtml); setDesignerProject(null); setDesignerRevision(value => value + 1); setSourceHtml(null); };
    const downloadHtml = () => {
        const content = buildContent();
        const url = URL.createObjectURL(new Blob([content.html || content.body], { type: "text/html;charset=utf-8" }));
        const link = document.createElement("a"); link.href = url; link.download = "promotional-email.html"; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const [audiences, setAudiences] = useState({ customers: true, subscribers: true, contacts: false, leads: false });
    const [counts, setCounts] = useState({ counts: {}, total: 0 });
    const [recipientCount, setRecipientCount] = useState(null);
    const [computing, setComputing] = useState(false);
    const [sending, setSending] = useState(false);

    const [testEmail, setTestEmail] = useState("");
    const [sendingTest, setSendingTest] = useState(false);


    const [savingDraft, setSavingDraft] = useState(false);
    const [draftId, setDraftId] = useState(null);
    const saveDraft = async () => {
        setSavingDraft(true);
        try {
            const res = await dispatch(handlePostRequest({ id: draftId || undefined, subject, previewText, content: buildContent(), audiences: selectedAudienceKeys }, "/marketing/campaigns/save", false, true));
            if (res?.success) { setDraftId(res.data?._id || draftId); toast.success("Draft saved"); fetchCampaigns(); }
        } finally { setSavingDraft(false); }
    };
    const reuseCampaign = async (row) => {
        const c = row.content || {};
        setDesignerProject(c.editorProject || null);
        setDesignerRevision(value => value + 1);
        setDraftId(row.status === "draft" ? row._id : null);
        setSubject(row.subject || ""); setPreviewText(row.previewText || "");
        setLayoutMode(c.mode === "branded" ? "branded" : "custom");
        if (Array.isArray(c.blocks)) { setDocumentHtml(buildEmailDocument(c.blocks, c.mode === "branded")); setSourceHtml(null); }
        else if (c.mode === "custom") { setDocumentHtml(c.html || "<p><br></p>"); setSourceHtml(null); }
        else if (c.body && !c.heading && !c.imageUrl && !c.ctaLabel) { setDocumentHtml(c.body); setSourceHtml(null); }
        else {
            const res = await dispatch(handlePostRequest({ subject: row.subject, previewText: row.previewText, content: c }, "/marketing/campaigns/preview", false, false));
            if (!res?.success || !res.data?.html) { toast.warn("Could not open this older email. Please retry."); return; }
            setLayoutMode("custom"); setDocumentHtml(res.data.html.replace(/#unsubscribe-preview/g, "{{unsubscribe_url}}")); setSourceHtml(null);
        }
        setAudiences(Object.fromEntries(AUDIENCE_META.map(a => [a.key, (row.audiences || []).includes(a.key)])));
        setActiveTab(0);
    };


    const selectedAudienceKeys = Object.keys(audiences).filter((k) => audiences[k]);
    const fetchCounts = useCallback(async () => {
        if (!canRead) return;
        const res = await handleGetRequest("/marketing/audience");
        if (mounted.current && res?.success) setCounts(res.data || { counts: {}, total: 0 });
    }, [canRead]);

    // Exact de-duplicated recipient count for the current selection (server-side,
    // debounced so toggling checkboxes doesn't spam the API).
    useEffect(() => {
        if (!canRead) return undefined;
        const keys = Object.keys(audiences).filter((k) => audiences[k]);
        if (keys.length === 0) {
            setComputing(false);
            setRecipientCount(0);
            return undefined;
        }
        let cancelled = false;
        setRecipientCount(null);
        setComputing(true);
        const t = setTimeout(async () => {
            const res = await dispatch(
                handlePostRequest({ audiences: keys }, "/marketing/audience/preview", false, false),
            );
            if (cancelled) return;
            setComputing(false);
            if (res?.success) setRecipientCount(res.data?.count ?? 0);
        }, 350);
        return () => {
            cancelled = true;
            clearTimeout(t);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [audiences]);

    useEffect(() => {
        fetchCounts();
    }, [fetchCounts]);

    const toggleAudience = (key) => setAudiences((prev) => ({ ...prev, [key]: !prev[key] }));

    const buildContent = () => {
        const snapshot = sourceHtml === null ? designerRef.current?.flush() : null;
        const value = snapshot?.html || emailHtml;
        const parsed = new DOMParser().parseFromString(normalizeCanvasEmail(value), "text/html");
        const body = Array.from(parsed.head.querySelectorAll("style")).map(node => node.outerHTML).join("") + parsed.body.innerHTML;
        return { mode: layoutMode, html: layoutMode === "custom" ? "<!doctype html>" + parsed.documentElement.outerHTML : "", body: layoutMode === "branded" ? body : "", editorProject: sourceHtml === null ? snapshot?.project || designerProject : undefined };
    };

    const validateCompose = () => {
        if (uploadingImage) { toast.warn("Wait for image uploads to finish"); return false; }
        if (!subject.trim()) { toast.warn("Add a subject line"); return false; }
        const outgoing = buildContent();
        const content = new DOMParser().parseFromString(outgoing.html || outgoing.body, "text/html");
        const error = content.body.textContent.trim() || content.querySelector("img,hr") ? "" : "Add text or images to your email";
        if (error) { toast.warn(error); return false; }
        return true;
    };

    const handleSendTest = async () => {
        if (!canWrite) {
            toast.info("You do not have permission to send promotional emails.");
            return;
        }
        if (!EMAIL_RE.test(testEmail.trim())) {
            toast.warn("Enter a valid test email address");
            return;
        }
        if (!validateCompose()) return;
        setSendingTest(true);
        try {
            const res = await dispatch(
                handlePostRequest(
                    { email: testEmail.trim(), subject: subject.trim(), previewText: previewText.trim(), content: buildContent() },
                    "/marketing/campaigns/test",
                    false,
                    true,
                ),
            );
            if (res?.success) toast.success(res.message || "Test email sent");
        } finally {
            setSendingTest(false);
        }
    };

    const doSend = async () => {
        setSending(true);
        try {
            const res = await dispatch(
                handlePostRequest(
                    {
                        subject: subject.trim(),
                        previewText: previewText.trim(),
                        content: buildContent(),
                        audiences: selectedAudienceKeys,
                    },
                    "/marketing/campaigns/send",
                    true,
                    true,
                ),
            );
            if (res?.success) {
                toast.success(res.message || "Campaign started");
                fetchCampaigns();
                setDraftId(null);
                setActiveTab(2);
            }
        } finally {
            setSending(false);
        }
    };

    const handleSend = () => {
        if (!canWrite) {
            toast.info("You do not have permission to send promotional emails.");
            return;
        }
        if (!validateCompose()) return;
        if (selectedAudienceKeys.length === 0) {
            toast.warn("Select at least one audience");
            return;
        }
        const n = recipientCount ?? 0;
        if (n === 0) {
            toast.warn("No recipients match the selected audience");
            return;
        }
        confirmDialog({
            message: `Send this promotional email to ${n.toLocaleString()} recipient(s)? This cannot be undone.`,
            header: "Confirm send",
            icon: "pi pi-send",
            acceptLabel: "Send now",
            rejectLabel: "Cancel",
            accept: doSend,
        });
    };

    /* ------------------------------ Subscribers ----------------------------- */
    const [subscribers, setSubscribers] = useState([]);
    const [subsTotal, setSubsTotal] = useState(0);
    const [subsLoading, setSubsLoading] = useState(false);
    const [subSearch, setSubSearch] = useState("");
    const [subStatus, setSubStatus] = useState("");
    const [newEmail, setNewEmail] = useState("");
    const [newName, setNewName] = useState("");
    const [importing, setImporting] = useState(false);
    const fileInputRef = useRef(null);

    const fetchSubscribers = useCallback(async () => {
        if (!canRead) return;
        setSubsLoading(true);
        try {
            const res = await handleGetRequest("/marketing/subscribers", {
                limit: 200,
                q: subSearch || undefined,
                status: subStatus || undefined,
            });
            if (mounted.current && res?.success) {
                setSubscribers(Array.isArray(res.data) ? res.data : []);
                setSubsTotal(res.meta?.total ?? (Array.isArray(res.data) ? res.data.length : 0));
            }
        } finally {
            if (mounted.current) setSubsLoading(false);
        }
    }, [subSearch, subStatus, canRead]);

    useEffect(() => {
        fetchSubscribers();
    }, [fetchSubscribers]);

    const handleAddSubscriber = async () => {
        if (!canWrite) {
            toast.info("You do not have permission to manage subscribers.");
            return;
        }
        if (!EMAIL_RE.test(newEmail.trim())) {
            toast.warn("Enter a valid email address");
            return;
        }
        const res = await dispatch(
            handlePostRequest({ email: newEmail.trim(), name: newName.trim() || undefined }, "/marketing/subscribers", false, true),
        );
        if (res?.success) {
            setNewEmail("");
            setNewName("");
            fetchSubscribers();
            fetchCounts();
        }
    };

    // Parse an uploaded Excel/CSV into { email, name } rows. Detects the email
    // column per row and pairs the first other non-email cell as the name.
    const parseRows = (text) => {
        const lines = String(text || "").split(/\r?\n/).filter((l) => l.trim().length > 0);
        const out = [];
        for (const line of lines) {
            const cells = line.split(/\t|,/).map((c) => c.trim().replace(/^"|"$/g, ""));
            const emailCell = cells.find((c) => EMAIL_RE.test(c));
            if (!emailCell) continue; // header rows / junk have no email
            const nameCell = cells.find((c) => c && c !== emailCell && !EMAIL_RE.test(c));
            out.push({ email: emailCell, name: nameCell || undefined });
        }
        return out;
    };

    const handleImportFile = async (file) => {
        if (!file) return;
        if (!canWrite) {
            toast.info("You do not have permission to manage subscribers.");
            return;
        }
        setImporting(true);
        try {
            const text = await readTabularFileAsText(file);
            const rows = parseRows(text);
            if (rows.length === 0) {
                toast.warn("No email addresses found in that file");
                return;
            }
            const res = await dispatch(handlePostRequest({ subscribers: rows }, "/marketing/subscribers/import", true, true));
            if (res?.success) {
                fetchSubscribers();
                fetchCounts();
            }
        } catch (error) {
            toast.error(error?.message || "Could not read that file");
        } finally {
            setImporting(false);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    const toggleStatus = async (row) => {
        if (!canWrite) {
            toast.info("You do not have permission to manage subscribers.");
            return;
        }
        const next = row.status === "subscribed" ? "unsubscribed" : "subscribed";
        const res = await handlePatchRequest({ status: next }, `/marketing/subscribers/${row._id}`);
        if (res?.success) {
            toast.success(`Marked ${next}`);
            fetchSubscribers();
            fetchCounts();
        }
    };

    const removeSubscriber = (row) => {
        if (!canWrite) {
            toast.info("You do not have permission to manage subscribers.");
            return;
        }
        confirmDialog({
            message: `Delete ${row.email}? They will be removed from the subscriber list.`,
            header: "Delete subscriber",
            icon: "pi pi-trash",
            acceptClassName: "p-button-danger",
            accept: async () => {
                const res = await dispatch(handleDeleteRequest({}, `/marketing/subscribers/${row._id}`));
                if (res?.success) {
                    fetchSubscribers();
                    fetchCounts();
                }
            },
        });
    };

    const exportSubscribers = () => {
        if (subscribers.length === 0) {
            toast.warn("Nothing to export");
            return;
        }
        exportJsonToExcel({
            data: subscribers.map((s) => ({
                email: s.email,
                name: s.name || "",
                status: s.status,
                source: s.source,
                joined: moment(s.createdAt).format("YYYY-MM-DD"),
            })),
            fileName: "prem-subscribers",
            sheetName: "Subscribers",
        });
    };

    /* -------------------------------- History ------------------------------- */
    const [campaigns, setCampaigns] = useState([]);
    const [campaignsLoading, setCampaignsLoading] = useState(false);

    const fetchCampaigns = useCallback(async () => {
        if (!canRead) return;
        setCampaignsLoading(true);
        try {
            const res = await handleGetRequest("/marketing/campaigns", { limit: 100, status: "all" });
            if (mounted.current && res?.success) setCampaigns(Array.isArray(res.data) ? res.data : []);
        } finally {
            if (mounted.current) setCampaignsLoading(false);
        }
    }, [canRead]);

    useEffect(() => {
        fetchCampaigns();
    }, [fetchCampaigns]);

    /* ------------------------------- Renderers ------------------------------ */
    const statusBody = (row) => (
        <Tag value={row.status} severity={row.status === "subscribed" ? "success" : "danger"} />
    );
    const sourceBody = (row) => <Tag value={row.source} severity="info" />;
    const joinedBody = (row) => moment(row.createdAt).format("DD MMM YYYY");
    const subActions = (row) => (
        <div style={{ display: "flex", gap: ".25rem" }}>
            <Button
                icon={row.status === "subscribed" ? "pi pi-ban" : "pi pi-check"}
                className="p-button-text p-button-sm"
                tooltip={row.status === "subscribed" ? "Unsubscribe" : "Re-subscribe"}
                disabled={!canWrite}
                onClick={() => toggleStatus(row)}
            />
            {/* Deleting a subscriber is destructive — hide it outright when unpermitted. */}
            {canWrite && (
                <Button
                    icon="pi pi-trash"
                    className="p-button-text p-button-danger p-button-sm"
                    tooltip="Delete"
                    onClick={() => removeSubscriber(row)}
                />
            )}
        </div>
    );

    const campaignStatusBody = (row) => {
        const sev = row.status === "sent" ? "success" : row.status === "failed" ? "danger" : row.status === "sending" ? "warning" : "secondary";
        return <Tag value={row.status} severity={sev} />;
    };
    const campaignAudienceBody = (row) => (Array.isArray(row.audiences) ? row.audiences.join(", ") : "");
    const campaignResultBody = (row) => (
        <span>
            <strong style={{ color: "#16a34a" }}>{row.sentCount || 0}</strong> sent
            {row.failedCount ? <span style={{ color: "#b91c1c" }}> · {row.failedCount} failed</span> : null}
            <span style={{ color: "#94a3b8" }}> / {row.recipientCount || 0}</span>
        </span>
    );
    const campaignDateBody = (row) => moment(row.createdAt).format("DD MMM YYYY, HH:mm");

    // Even the audience counts, subscriber list and send history are marketing data.
    if (!canRead) {
        return (
            <div className="promo-page">
                <style>{PAGE_CSS}</style>
                <div className="grid">
                    <div className="col-12">
                        <div className="card">
                            <h4 style={{ margin: 0 }}>Promotional Email</h4>
                            <p className="promo-hint-line" style={{ marginBottom: 0 }}>
                                You don&apos;t have access to promotional email. Ask an admin for the marketing permission.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="promo-page">
            <style>{PAGE_CSS}</style>
            <ConfirmDialog />

            <div className="grid">
                <div className="col-12">
                    <div className="card">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: ".5rem" }}>
                            <div>
                                {!embedded && <h4 style={{ margin: 0 }}>Promotional Email</h4>}
                                <p className="promo-hint-line" style={{ margin: ".25rem 0 0" }}>
                                    Compose a promotional email, preview it live, and send it to your customers and subscribers.
                                </p>
                            </div>
                            <Tag value={`${counts.total?.toLocaleString?.() ?? 0} reachable contacts`} severity="info" icon="pi pi-users" />
                        </div>

                        <TabView activeIndex={activeTab} onTabChange={(e) => setActiveTab(e.index)}>
                            {/* ------------------------------ COMPOSE ------------------------------ */}
                            <TabPanel header="Compose & Send" leftIcon="pi pi-pencil mr-2">
                                <div ref={splitRef} className={`promo-grid${resizingPanels ? " is-resizing" : ""}`} style={{ "--editor-width": `${editorWidth}%` }}>
                                    {/* Left: editor */}
                                    <div>
                                        <div className="promo-message-fields">
                                        <div className="promo-field">
                                            <label>Subject line *</label>
                                            <InputText value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Flat 20% off all corrugated boxes this week" style={{ width: "100%" }} />
                                        </div>
                                        <div className="promo-field">
                                            <label>Inbox preview text</label>
                                            <InputText value={previewText} onChange={(e) => setPreviewText(e.target.value)} placeholder="Short snippet shown after the subject in the inbox" style={{ width: "100%" }} />
                                        </div>

                                        </div>
                                        <div className="promo-compose-controls">
                                        <div className="promo-field promo-layout-control">
                                            <label>Email layout</label>
                                            <div role="group" aria-label="Email layout" title={layoutMode === "branded" ? "Fixed Prem header and footer; edit the body below." : "Build the whole email below."} style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                                                <Button label="Branded template" aria-pressed={layoutMode === "branded"} className={layoutMode === "branded" ? "" : "p-button-outlined"} disabled={uploadingImage || !canWrite || sourceHtml !== null} onClick={() => setLayoutMode("branded")} />
                                                <Button label="Blank email" aria-pressed={layoutMode === "custom"} className={layoutMode === "custom" ? "" : "p-button-outlined"} disabled={uploadingImage || !canWrite || sourceHtml !== null} onClick={() => setLayoutMode("custom")} />
                                            </div>
                                        </div>
                                        <div className="promo-toolbar promo-editor-actions">
                                            <Button label="Visual editor" aria-pressed={sourceHtml === null} disabled={!canWrite || uploadingImage || sourceHtml === null} className="p-button-outlined" onClick={openVisual} />
                                            <Button label="HTML code" aria-pressed={sourceHtml !== null} disabled={!canWrite || uploadingImage || sourceHtml !== null} className="p-button-outlined" onClick={openSource} />
                                            <Button label="Download HTML" icon="pi pi-download" className="p-button-text" onClick={downloadHtml} />
                                        </div>
                                        </div>
                                        {sourceHtml !== null ? <div className="promo-field">
                                            <label htmlFor="email-source">{layoutMode === "branded" ? "Body HTML (Prem header and footer stay fixed)" : "Complete email HTML"}</label>
                                            <textarea id="email-source" spellCheck={false} value={sourceHtml} disabled={!canWrite} onChange={e => setSourceHtml(e.target.value)} style={{ width: "100%", minHeight: 480, padding: 14, fontFamily: "monospace", fontSize: 13 }} />
                                            <small>Use inline CSS and tables for email layouts. Image addresses go in img src; click destinations go in a href. Blank emails can use {"{{unsubscribe_url}}"} for their unsubscribe link. Custom HTML is saved, previewed and sent as edited.</small>
                                        </div> : <Suspense fallback={<p>Loading email designer...</p>}><EmailDesigner ref={designerRef} html={documentHtml} project={designerProject} revision={designerRevision} onChange={handleDesignChange} canWrite={canWrite} onBusy={setUploadingImage} /></Suspense>}
                                        <h3 className="promo-section-title">Audience & delivery</h3>
                                        {/* Audience */}
                                        <div className="promo-field">
                                            <label>Send to</label>
                                            <div className="promo-audience">
                                                {AUDIENCE_META.map((a) => (
                                                    <div className="promo-audience-row" key={a.key}>
                                                        <Checkbox inputId={`aud-${a.key}`} checked={!!audiences[a.key]} onChange={() => toggleAudience(a.key)} />
                                                        <div className="promo-audience-main">
                                                            <label htmlFor={`aud-${a.key}`} className="promo-audience-name" style={{ margin: 0, cursor: "pointer" }}>{a.label}</label>
                                                            <span className="promo-audience-hint">{a.hint}</span>
                                                        </div>
                                                        <span className="promo-audience-count">{(counts.counts?.[a.key] ?? 0).toLocaleString()}</span>
                                                    </div>
                                                ))}
                                                <div className="promo-total">
                                                    <span>Unique recipients (deduplicated)</span>
                                                    <span>{computing ? "…" : (recipientCount ?? 0).toLocaleString()}</span>
                                                </div>
                                            </div>
                                        </div>

                                        <Button label="Save draft" icon="pi pi-save" className="p-button-outlined" loading={savingDraft} disabled={!canWrite || uploadingImage} onClick={saveDraft} />
                                        {/* Test + Send */}
                                        <div className="promo-field">
                                            <label>Send a test to yourself first</label>
                                            <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
                                                <InputText value={testEmail} onChange={(e) => setTestEmail(e.target.value)} placeholder="you@company.com" style={{ flex: 1, minWidth: 200 }} />
                                                <Button label="Send test" icon="pi pi-send" className="p-button-outlined" loading={sendingTest} disabled={!canWrite} onClick={handleSendTest} />
                                            </div>
                                        </div>

                                        <Button
                                            label={sending ? "Sending…" : `Send campaign${recipientCount ? ` to ${recipientCount.toLocaleString()}` : ""}`}
                                            icon="pi pi-megaphone"
                                            className="p-button-danger"
                                            style={{ width: "100%", marginTop: ".5rem" }}
                                            loading={sending}
                                            disabled={!canWrite || computing || recipientCount === null || sendingTest || uploadingImage || sending}
                                            onClick={handleSend}
                                        />
                                        {!canWrite ? <small style={{ color: "#b42318" }}>You do not have permission to send promotional emails.</small> : null}
                                    </div>

                                    <button type="button" className="promo-divider" role="separator" aria-label="Resize editor and preview panels" aria-orientation="vertical" aria-valuemin={30} aria-valuemax={75} aria-valuenow={Math.round(editorWidth)} tabIndex={0}
                                        onPointerDown={resizePanels} onPointerMove={movePanels} onPointerUp={stopPanelResize} onPointerCancel={stopPanelResize} onLostPointerCapture={() => setResizingPanels(false)}
                                        onDoubleClick={() => setEditorWidth(55)}
                                        onKeyDown={event => {
                                            if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
                                                event.preventDefault();
                                                setEditorWidth(value => event.key === "Home" ? 30 : event.key === "End" ? 75 : clampPanel(value + (event.key === "ArrowLeft" ? -2 : 2)));
                                            }
                                        }} />
                                    {/* Right: live preview */}
                                    <div>
                                        <div className="promo-preview-wrap">
                                            <label style={{ fontWeight: 600, color: "#334155", marginBottom: ".35rem", display: "block" }}>Live preview</label>
                                            <PromoEmailPreview
                                                subject={subject}
                                                previewText={previewText}
                                                mode={layoutMode}
                                                html={layoutMode === "custom" ? emailHtml : ""}
                                                body={layoutMode === "branded" ? emailHtml : ""}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </TabPanel>

                            {/* ---------------------------- SUBSCRIBERS ---------------------------- */}
                            <TabPanel header="Subscribers" leftIcon="pi pi-users mr-2">
                                <div className="promo-toolbar">
                                    <span className="p-input-icon-left">
                                        <i className="pi pi-search" />
                                        <InputText value={subSearch} onChange={(e) => setSubSearch(e.target.value)} placeholder="Search email or name" />
                                    </span>
                                    <Dropdown value={subStatus} options={STATUS_FILTER_OPTIONS} onChange={(e) => setSubStatus(e.value)} placeholder="Status" />
                                    <span style={{ color: "#64748b" }}>{subsTotal.toLocaleString()} total</span>
                                    <div style={{ marginLeft: "auto", display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
                                        <input ref={fileInputRef} type="file" accept=".xlsx,.xlsm,.csv,.tsv,.txt" style={{ display: "none" }} onChange={(e) => handleImportFile(e.target.files?.[0])} />
                                        <Button label="Import Excel/CSV" icon="pi pi-file-import" className="p-button-outlined" loading={importing} disabled={!canWrite} onClick={() => fileInputRef.current?.click()} />
                                        <Button label="Export" icon="pi pi-file-excel" className="p-button-outlined p-button-success" onClick={exportSubscribers} />
                                    </div>
                                </div>

                                {canWrite ? (
                                    <div className="promo-toolbar" style={{ background: "#f8fafc", padding: ".75rem", borderRadius: 10 }}>
                                        <InputText value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Name (optional)" />
                                        <InputText value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="email@example.com" onKeyDown={(e) => e.key === "Enter" && handleAddSubscriber()} />
                                        <Button label="Add subscriber" icon="pi pi-plus" onClick={handleAddSubscriber} />
                                    </div>
                                ) : null}

                                <p className="promo-hint-line">
                                    Import accepts .xlsx / .csv with an email column (a name column is optional). Existing emails are updated, not duplicated.
                                </p>

                                <DataTable value={subscribers} loading={subsLoading} paginator rows={10} rowsPerPageOptions={[10, 25, 50]} dataKey="_id" emptyMessage="No subscribers yet" responsiveLayout="scroll">
                                    <Column field="email" header="Email" sortable />
                                    <Column field="name" header="Name" body={(r) => r.name || "—"} sortable />
                                    <Column field="status" header="Status" body={statusBody} sortable />
                                    <Column field="source" header="Source" body={sourceBody} sortable />
                                    <Column field="createdAt" header="Joined" body={joinedBody} sortable />
                                    <Column header="" body={subActions} style={{ width: 100 }} />
                                </DataTable>
                            </TabPanel>

                            {/* ------------------------------ HISTORY ------------------------------ */}
                            <TabPanel header="Drafts & history" leftIcon="pi pi-history mr-2">
                                <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: ".5rem" }}>
                                    <Button label="Refresh" icon="pi pi-refresh" className="p-button-text" onClick={fetchCampaigns} />
                                </div>
                                <DataTable value={campaigns} loading={campaignsLoading} paginator rows={10} dataKey="_id" emptyMessage="No campaigns sent yet" responsiveLayout="scroll">
                                    <Column field="subject" header="Subject" sortable />
                                    <Column header="Reuse" body={row => <Button label={row.status === "draft" ? "Open draft" : "Use as template"} className="p-button-text" onClick={() => reuseCampaign(row)} />} />
                                    <Column header="Audience" body={campaignAudienceBody} />
                                    <Column field="status" header="Status" body={campaignStatusBody} sortable />
                                    <Column header="Result" body={campaignResultBody} />
                                    <Column field="createdByName" header="Sent by" body={(r) => r.createdByName || "—"} />
                                    <Column field="createdAt" header="Date" body={campaignDateBody} sortable />
                                </DataTable>
                            </TabPanel>
                        </TabView>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default PromotionalEmail;
