import React, { useEffect, useMemo, useRef, useState } from "react";
import { useFormContext } from "react-hook-form";
import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { InputText } from "primereact/inputtext";
import { ProgressBar } from "primereact/progressbar";
import { toast } from "react-toastify";
import { useCategories } from "../../../hooks/useProductQuery";
import { productService } from "../../../services/productService";
import { DEV } from "../../../services/constants";
import {
    createComboContentKey,
    formatComboContentValue,
    isComboContentField,
    isComboPackCategory,
    parseComboContentValue,
    resolveComboContentImageUrl,
} from "../../../utils/comboPacks";
import "./ComboContentsSection.css";

const getRowErrors = (rows) => {
    const names = new Map();
    return rows.map((row) => {
        const parsed = parseComboContentValue(row.value);
        const normalizedName = String(row.label || "").trim().toLowerCase();
        const errors = {};
        if (!normalizedName) errors.label = "Enter the included product name.";
        if (normalizedName) names.set(normalizedName, (names.get(normalizedName) || 0) + 1);
        if (!(Number(parsed.quantity) > 0)) errors.quantity = "Enter a quantity greater than zero.";
        return { errors, normalizedName };
    }).map(({ errors, normalizedName }) => ({
        ...errors,
        ...(normalizedName && names.get(normalizedName) > 1
            ? { label: "Each included product name must be unique." }
            : {}),
    }));
};

const ComboImagePreview = ({ imageKey, name }) => {
    const [failed, setFailed] = useState(false);

    useEffect(() => setFailed(false), [imageKey]);

    if (!imageKey || failed) {
        return (
            <div className="ComboContents__placeholder" aria-label={imageKey ? `Image unavailable for ${name || "included product"}` : "No image uploaded"}>
                <i className="pi pi-image" aria-hidden="true" />
                <span>{imageKey ? "Image unavailable" : "No image"}</span>
            </div>
        );
    }

    return (
        <img
            src={resolveComboContentImageUrl(imageKey, DEV)}
            alt={`Preview of ${name || "included product"}`}
            onError={() => setFailed(true)}
        />
    );
};

export const ComboContentsSection = ({ readOnly = false }) => {
    const { watch, setValue } = useFormContext();
    const { data: categories } = useCategories();
    const [uploadProgress, setUploadProgress] = useState({});
    const [statusMessage, setStatusMessage] = useState("");
    const categoryId = watch("categoryId");
    const allFields = watch("seo.overviewFields") || [];
    const categoriesList = Array.isArray(categories) ? categories : [];
    const category = categoriesList.find((item) => String(item?._id) === String(categoryId));
    const comboRows = useMemo(
        () => allFields.filter(isComboContentField),
        [allFields],
    );
    const allFieldsRef = useRef(allFields);
    const comboRowsRef = useRef(comboRows);
    const errors = useMemo(() => getRowErrors(comboRows), [comboRows]);

    useEffect(() => {
        allFieldsRef.current = allFields;
        comboRowsRef.current = comboRows;
    }, [allFields, comboRows]);

    useEffect(() => {
        setValue("isComboPack", isComboPackCategory(category), { shouldValidate: true });
    }, [category, setValue]);

    if (!isComboPackCategory(category)) return null;

    const replaceComboRows = (nextRows) => {
        const ordinaryRows = allFieldsRef.current.filter((field) => !isComboContentField(field));
        setValue("seo.overviewFields", [...ordinaryRows, ...nextRows], {
            shouldDirty: true,
            shouldValidate: true,
        });
    };

    const updateRowByKey = (rowKey, patch) => {
        const currentRows = comboRowsRef.current;
        const current = currentRows.find((row) => row.key === rowKey);
        if (!current) return;
        const parsed = parseComboContentValue(current.value);
        const nextParts = { ...parsed, ...patch };
        const next = currentRows.map((row) => row.key === rowKey
            ? {
                ...row,
                ...(patch.label !== undefined ? { label: patch.label } : {}),
                ...(patch.visible !== undefined ? { visible: patch.visible } : {}),
                value: formatComboContentValue(nextParts),
            }
            : row);
        replaceComboRows(next);
    };

    const updateRow = (index, patch) => {
        const rowKey = comboRowsRef.current[index]?.key;
        if (rowKey) updateRowByKey(rowKey, patch);
    };

    const addRow = () => {
        replaceComboRows([
            ...comboRows,
            {
                key: createComboContentKey(),
                label: "",
                value: formatComboContentValue({ quantity: "", imageKey: "" }),
                visible: true,
            },
        ]);
        setStatusMessage("Included product added.");
    };

    const moveRow = (index, direction) => {
        const target = index + direction;
        if (target < 0 || target >= comboRows.length) return;
        const next = [...comboRows];
        [next[index], next[target]] = [next[target], next[index]];
        replaceComboRows(next);
        setStatusMessage(`Included product moved ${direction < 0 ? "up" : "down"}.`);
    };

    const removeRow = (index) => {
        const metadata = parseComboContentValue(comboRows[index]?.value);
        replaceComboRows(comboRows.filter((_, rowIndex) => rowIndex !== index));
        if (metadata.imageKey) {
            productService.deleteProductImages([metadata.imageKey]).catch(() => {});
        }
        setStatusMessage("Included product removed.");
    };

    const uploadRowImage = async (index, file) => {
        if (!file) return;
        const row = comboRows[index];
        const previousImageKey = parseComboContentValue(row.value).imageKey;
        setUploadProgress((current) => ({ ...current, [row.key]: 0 }));
        setStatusMessage(`Uploading image for ${row.label || `included product ${index + 1}`}.`);

        try {
            const result = await productService.uploadImage(
                file,
                (percent) => setUploadProgress((current) => ({ ...current, [row.key]: percent })),
                { purpose: "combo-content" },
            );
            updateRowByKey(row.key, { imageKey: result.key });
            if (previousImageKey && previousImageKey !== result.key) {
                productService.deleteProductImages([previousImageKey]).catch(() => {});
            }
            setStatusMessage(`Image uploaded for ${row.label || `included product ${index + 1}`}.`);
        } catch (error) {
            const message = error?.message || "Image upload failed";
            toast.error(message);
            setStatusMessage(message);
        } finally {
            setUploadProgress((current) => {
                const next = { ...current };
                delete next[row.key];
                return next;
            });
        }
    };

    return (
        <section className="ComboContents" aria-labelledby="combo-contents-heading">
            <div className="ComboContents__header">
                <div>
                    <h3 id="combo-contents-heading">Products Included in This Pack</h3>
                    <p>
                        Add the name, administrative quantity, and approved product photograph for each item in one complete pack.
                    </p>
                </div>
                {!readOnly && (
                    <Button
                        type="button"
                        label="Add product"
                        icon="pi pi-plus"
                        className="p-button-outlined"
                        onClick={addRow}
                    />
                )}
            </div>

            <p className="ComboContents__status" role="status" aria-live="polite">
                {statusMessage || (comboRows.length === 0
                    ? "No included products added."
                    : `${comboRows.length} included product${comboRows.length === 1 ? "" : "s"}.`)}
            </p>

            {comboRows.length === 0 ? (
                <div className="ComboContents__empty">
                    Add the first product customers receive in this pack.
                </div>
            ) : (
                <div className="ComboContents__rows">
                    {comboRows.map((row, index) => {
                        const parsed = parseComboContentValue(row.value);
                        const rowErrors = errors[index] || {};
                        const inputId = `combo-image-${row.key}`;
                        const isUploading = uploadProgress[row.key] !== undefined;
                        const actionName = row.label || `included product ${index + 1}`;
                        return (
                            <fieldset className="ComboContents__row" key={row.key} disabled={readOnly}>
                                <legend>Included product {index + 1}</legend>

                                <div className="ComboContents__media">
                                    <div className="ComboContents__preview">
                                        <ComboImagePreview imageKey={parsed.imageKey} name={row.label} />
                                    </div>
                                    {!readOnly && (
                                        <>
                                            <input
                                                id={inputId}
                                                className="ComboContents__fileInput"
                                                type="file"
                                                accept="image/jpeg,image/png,image/webp"
                                                disabled={isUploading}
                                                onChange={(event) => {
                                                    const file = event.target.files?.[0];
                                                    event.target.value = "";
                                                    void uploadRowImage(index, file);
                                                }}
                                            />
                                            <label className="p-button p-component p-button-outlined ComboContents__upload" htmlFor={inputId}>
                                                <i className={`pi ${isUploading ? "pi-spin pi-spinner" : "pi-upload"}`} aria-hidden="true" />
                                                <span>{parsed.imageKey ? "Replace image" : "Upload image"}</span>
                                            </label>
                                            {isUploading && (
                                                <ProgressBar value={uploadProgress[row.key]} showValue={false} className="ComboContents__progress" />
                                            )}
                                        </>
                                    )}
                                </div>

                                <label>
                                    <span>Product name</span>
                                    <InputText
                                        value={row.label || ""}
                                        onChange={(event) => updateRow(index, { label: event.target.value })}
                                        aria-invalid={Boolean(rowErrors.label)}
                                    />
                                    {rowErrors.label && <small className="p-error">{rowErrors.label}</small>}
                                </label>
                                <label>
                                    <span>Quantity</span>
                                    <InputText
                                        value={parsed.quantity}
                                        inputMode="decimal"
                                        onChange={(event) => updateRow(index, { quantity: event.target.value })}
                                        aria-invalid={Boolean(rowErrors.quantity)}
                                    />
                                    {rowErrors.quantity && <small className="p-error">{rowErrors.quantity}</small>}
                                </label>
                                <div className="ComboContents__visibility">
                                    <Checkbox
                                        inputId={`combo-visible-${row.key}`}
                                        checked={row.visible !== false}
                                        onChange={(event) => updateRow(index, { visible: event.checked })}
                                    />
                                    <label htmlFor={`combo-visible-${row.key}`}>Show on storefront</label>
                                </div>
                                {!readOnly && (
                                    <div className="ComboContents__actions" aria-label={`Actions for ${actionName}`}>
                                        <Button type="button" icon="pi pi-arrow-up" aria-label={`Move ${actionName} up`} className="p-button-text" disabled={index === 0} onClick={() => moveRow(index, -1)} />
                                        <Button type="button" icon="pi pi-arrow-down" aria-label={`Move ${actionName} down`} className="p-button-text" disabled={index === comboRows.length - 1} onClick={() => moveRow(index, 1)} />
                                        <Button type="button" icon="pi pi-trash" aria-label={`Remove ${actionName}`} className="p-button-text p-button-danger" onClick={() => removeRow(index)} />
                                    </div>
                                )}
                            </fieldset>
                        );
                    })}
                </div>
            )}
        </section>
    );
};
