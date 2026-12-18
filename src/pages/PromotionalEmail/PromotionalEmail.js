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
import "./PromotionalEmail.css";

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

const PROMO_TAB_KEYS = ["compose", "subscribers", "history"];

function PromotionalEmail({ embedded = false, initialTab = 0, onSectionChange }) {
    const dispatch = useDispatch();
    const mounted = useRef(true);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    // Sending / testing a campaign and managing subscribers need marketing:write;
    // even looking at the audience, subscribers and history needs marketing:read.
    const canWrite = can("marketing:write");
    const canRead = can("marketing:read") || canWrite;
    const [activeTab, setActiveTab] = useState(initialTab);
    const selectTab = useCallback((index) => {
        setActiveTab(index);
        onSectionChange?.(PROMO_TAB_KEYS[index] || "compose");
    }, [onSectionChange]);
    useEffect(() => setActiveTab(initialTab), [initialTab]);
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
        selectTab(0);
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
                selectTab(2);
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
            <ConfirmDialog />

            <div className="grid">
                <div className="col-12">
                    <div className="card">
                        <div className="promo-page-header">
                            <div>
                                {!embedded && <h4 style={{ margin: 0 }}>Promotional Email</h4>}
                                <p className="promo-hint-line promo-page-intro">
                                    Compose a promotional email, preview it live, and send it to your customers and subscribers.
                                </p>
                            </div>
                            <div className="promo-page-actions">
                                <Tag value={`${counts.total?.toLocaleString?.() ?? 0} reachable contacts`} severity="info" icon="pi pi-users" />
                            </div>
                        </div>

                        <TabView activeIndex={activeTab} onTabChange={(e) => selectTab(e.index)}>
                            {/* ------------------------------ COMPOSE ------------------------------ */}
                            <TabPanel header="Compose & Send" leftIcon="pi pi-pencil mr-2">
                                <div ref={splitRef} className={`promo-grid${resizingPanels ? " is-resizing" : ""}`} style={{ "--editor-width": `${editorWidth}%` }}>
                                    {/* Left: editor */}
                                    <div className="promo-editor-pane">
                                        <div className="promo-message-fields">
                                        <div className="promo-field">
                                            <label htmlFor="campaign-subject">Subject line *</label>
                                            <InputText id="campaign-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Flat 20% off all corrugated boxes this week" style={{ width: "100%" }} />
                                        </div>
                                        <div className="promo-field">
                                            <label htmlFor="campaign-preview-text">Inbox preview text</label>
                                            <InputText id="campaign-preview-text" value={previewText} onChange={(e) => setPreviewText(e.target.value)} placeholder="Short snippet shown after the subject in the inbox" style={{ width: "100%" }} />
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
                                    <div className="promo-preview-pane">
                                        <div className="promo-preview-wrap">
                                            <h3 className="promo-pane-title">Live preview</h3>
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
                            <TabPanel header="Campaign history" leftIcon="pi pi-history mr-2">
                                <div className="promo-history-header">
                                    <div>
                                        <h3>Drafts and sent campaigns</h3>
                                        <p>Open saved drafts, reuse a previous campaign, or review delivery results.</p>
                                    </div>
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
