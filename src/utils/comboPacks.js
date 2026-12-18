export const COMBO_PACK_CATEGORY_SLUG = "combo-packs";
export const COMBO_CONTENT_KEY_PREFIX = "combo-content-";

const slugify = (value) => String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const isComboPackCategory = (category) =>
    String(category?.slug || "").trim().toLowerCase() === COMBO_PACK_CATEGORY_SLUG;

export const isComboContentField = (field) =>
    String(field?.key || "").startsWith(COMBO_CONTENT_KEY_PREFIX);

export const getComboContentFields = (product) => {
    const fields = product?.overview_fields || product?.seo?.overview_fields || product?.seo?.overviewFields || [];
    return Array.isArray(fields) ? fields.filter(isComboContentField) : [];
};

export const createComboContentKey = (label = "item") => {
    const stableId = globalThis.crypto?.randomUUID?.()
        || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    return `${COMBO_CONTENT_KEY_PREFIX}${slugify(label) || "item"}-${stableId}`;
};

export const parseComboContentValue = (value) => {
    const raw = String(value || "").trim();
    if (raw.startsWith("{")) {
        try {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                return {
                    quantity: parsed.quantity ?? "",
                    imageKey: typeof parsed.imageKey === "string" ? parsed.imageKey.trim() : "",
                };
            }
        } catch {
            return { quantity: "", imageKey: "" };
        }
    }

    // Compatibility with the earlier "20 items" overview convention.
    const legacyQuantity = raw.match(/^([0-9]+(?:\.[0-9]+)?)(?:\s|$)/)?.[1] || "";
    return { quantity: legacyQuantity, imageKey: "" };
};

export const formatComboContentValue = ({ quantity, imageKey }) => JSON.stringify({
    quantity: String(quantity ?? "").trim(),
    ...(String(imageKey || "").trim() ? { imageKey: String(imageKey).trim() } : {}),
});

export const resolveComboContentImageUrl = (imageKey, apiBaseUrl) => {
    const key = String(imageKey || "").trim();
    if (!key) return "";
    if (/^https?:\/\//i.test(key)) return key;
    return `${String(apiBaseUrl || "").replace(/\/+$/, "")}/getImage?image=${encodeURIComponent(key)}`;
};
