import { z } from "zod";
import { isComboContentField, parseComboContentValue } from "../utils/comboPacks";

export const priceListItemSchema = z.object({
    number: z.preprocess((val) => Number(val), z.number().int().positive("Quantity must be a positive integer")),
    sellingPrice: z.preprocess((val) => Number(val), z.number().min(0, "Selling price cannot be negative")),
    originalPrice: z.preprocess((val) => (val === "" || val === undefined) ? undefined : Number(val), z.number().positive("Original price must be greater than 0").optional()),
    discount: z.preprocess((val) => (val === "" || val === undefined) ? 0 : Number(val), z.number().min(0, "Discount cannot be negative").max(100, "Discount cannot exceed 100%").optional()),
    packWeight: z.preprocess((val) => (val === "" || val === undefined) ? undefined : Number(val), z.number().positive("Weight must be positive").optional()),
    stockQuantity: z.preprocess((val) => (val === "" || val === undefined || val === null) ? 0 : Number(val), z.number().min(0, "Stock quantity cannot be negative")),
});

export const overviewFieldSchema = z.object({
    key: z.string().min(1, "Key is required"),
    label: z.string().min(1, "Label is required"),
    value: z.string().optional(),
    visible: z.boolean().default(true),
});

const productFormBaseSchema = z.object({
    name: z.string().min(1, "Product name is required").max(100, "Product name too long"),
    product_id: z.string().min(1, "SKU/Product ID is required").regex(/^[A-Za-z0-9-_]+$/, "SKU can only contain letters, numbers, hyphens and underscores"),
    slug: z.string().min(1, "Slug is required").regex(/^[a-zA-Z0-9-_]+$/, "Slug can only contain letters, numbers, hyphens, and underscores"),
    brandId: z.string().optional(),
    categoryId: z.string().min(1, "Category is required"),
    subCategoryId: z.string().optional(),
    isComboPack: z.boolean().default(false),
    // GST is optional: blank means "inherit the category's GST". An empty string
    // becomes undefined here (not 0) so it is omitted from the payload downstream.
    gst: z.preprocess(
        (val) => (val === "" || val === undefined || val === null ? undefined : Number(val)),
        z.number().min(0, "GST cannot be negative").max(1, "GST must be a decimal value between 0 and 1 (e.g. 0.18 for 18%)").optional(),
    ),
    // Identity + tax/compliance fields (persisted as first-class product columns).
    model: z.string().optional(),
    hsn_code: z.string().optional(),
    sac_code: z.string().optional(),
    tax_category: z.string().optional(),
    // Per-product overrides for category common fields (key -> value). Blank
    // entries are stripped before submit so the product inherits those defaults.
    common_overrides: z.record(z.any()).optional(),
    description: z.string().optional(),
    aboutItem: z.string().optional(),
    usage: z.string().optional(),
    deliveryTime: z.string().optional(),
    top_product: z.boolean().default(false),
    deal_product: z.boolean().default(false),
    
    media: z.object({
        thumbnail: z.string().min(1, "Thumbnail image is required"),
        images: z.array(z.string()).min(1, "At least one gallery image is required"),
        videos: z.array(z.string()).optional(),
        documents: z.array(z.string()).optional(),
    }),

    pricing: z.object({
        basePrice: z.preprocess((val) => (val === "" || val === undefined) ? undefined : Number(val), z.number().min(0, "Base price cannot be negative").optional()),
        priceList: z.array(priceListItemSchema).min(1, "At least one pricing tier is required"),
    }),

    inventory: z.object({
        availableStock: z.preprocess((val) => (val === "" || val === undefined || val === null) ? 0 : Number(val), z.number().min(0, "Available stock cannot be negative")),
        reservedStock: z.preprocess((val) => (val === "" || val === undefined) ? 0 : Number(val), z.number().min(0, "Reserved stock cannot be negative").default(0)),
        minimumStock: z.preprocess((val) => (val === "" || val === undefined) ? 0 : Number(val), z.number().min(0, "Minimum stock cannot be negative").default(0)),
        warehouse: z.string().optional(),
    }),

    specification: z.record(z.any()),

    seo: z.object({
        metaTitle: z.string().max(60, "Meta title should be maximum 60 characters").optional(),
        metaDescription: z.string().max(160, "Meta description should be maximum 160 characters").optional(),
        canonicalUrl: z.string().url("Must be a valid URL").or(z.string().length(0)).optional(),
        keywords: z.array(z.string()).default([]),
        schemaMarkup: z.string().optional(),
        overviewFields: z.array(overviewFieldSchema).default([]),
    }),

    // Storefront field-visibility map (key -> boolean). A missing key means the
    // field is shown; only an explicit `false` hides it on the product page.
    fieldVisibility: z.record(z.boolean()).default({}),

    buyItWithIds: z.array(z.string()).default([]),
    relatedProductIds: z.array(z.string()).default([]),
});

const validateProductForm = (values, ctx) => {
    (values.pricing?.priceList || []).forEach((tier, index) => {
        if (!(Number(tier?.sellingPrice) > 0)) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["pricing", "priceList", index, "sellingPrice"],
                message: "Selling price must be greater than 0",
            });
        }
    });

    const overviewRows = values.seo?.overviewFields || [];
    const comboRows = overviewRows
        .map((row, index) => ({ row, index }))
        .filter(({ row }) => isComboContentField(row));
    if (values.isComboPack && comboRows.length === 0) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["seo", "overviewFields"],
            message: "Add at least one included product to this Combo Pack",
        });
    }

    const names = new Map();
    const keys = new Map();
    comboRows.forEach(({ row }) => {
        const name = String(row.label || "").trim().toLowerCase();
        if (name) names.set(name, (names.get(name) || 0) + 1);
        const key = String(row.key || "").trim();
        if (key) keys.set(key, (keys.get(key) || 0) + 1);
    });
    comboRows.forEach(({ row, index }) => {
        const parsed = parseComboContentValue(row.value);
        const name = String(row.label || "").trim().toLowerCase();
        if (!name || names.get(name) > 1) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["seo", "overviewFields", index, "label"],
                message: !name ? "Included product name is required" : "Included product names must be unique",
            });
        }
        if (keys.get(String(row.key || "").trim()) > 1) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["seo", "overviewFields", index, "key"],
                message: "Included product keys must be unique",
            });
        }
        if (!(Number(parsed.quantity) > 0)) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["seo", "overviewFields", index, "value"],
                message: "Included quantity must be greater than zero",
            });
        }
        if (parsed.imageKey && /^(?:blob:|data:|https?:\/\/)/i.test(parsed.imageKey)) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["seo", "overviewFields", index, "value"],
                message: "Included product image must use a saved upload key",
            });
        }
    });
};

export const productFormSchema = productFormBaseSchema.superRefine(validateProductForm);

export const collectFormErrorMessages = (errors) => {
    const messages = [];
    const seen = new Set();
    const visit = (node) => {
        if (!node || typeof node !== "object") return;
        if (typeof node.message === "string" && node.message.trim()) {
            const msg = node.message.trim();
            if (!seen.has(msg)) {
                seen.add(msg);
                messages.push(msg);
            }
        }
        if (Array.isArray(node)) {
            node.forEach(visit);
            return;
        }
        Object.values(node).forEach(visit);
    };
    visit(errors);
    return messages;
};

/**
 * Variant used when the signed-in role may only edit the SEO field scope.
 *
 * The full schema requires a thumbnail, at least one gallery image and at least
 * one pricing tier. Those sections are hidden from an SEO-only user, so on a
 * legacy product that is missing any of them react-hook-form would reject the
 * submit before `onSubmit` ever ran — and the user would have no way to fix it.
 * Relaxing exactly those three minimums keeps SEO saves possible while leaving
 * the rules untouched for catalog editors. There is no integrity risk: the
 * backend narrows an SEO-only request to the SEO field whitelist
 * (authorizeScoped + SEO_PRODUCT_FIELDS), so media/pricing are never written by
 * this path regardless of what the form holds.
 */
export const seoOnlyProductFormSchema = productFormBaseSchema.extend({
    media: z.object({
        thumbnail: z.string().optional(),
        images: z.array(z.string()).default([]),
        videos: z.array(z.string()).optional(),
        documents: z.array(z.string()).optional(),
    }),
    pricing: z.object({
        basePrice: z.preprocess((val) => (val === "" || val === undefined) ? undefined : Number(val), z.number().min(0, "Base price cannot be negative").optional()),
        priceList: z.array(priceListItemSchema).default([]),
    }),
}).superRefine(validateProductForm);
