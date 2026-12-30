import type { CalculationResult, CalculationSnapshot } from "../types/index.js";

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isSafeNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function validOptionalFiniteNumbers(
  row: RecordValue,
  fields: readonly string[],
): boolean {
  return fields.every(
    (field) => row[field] === undefined || isFiniteNumber(row[field]),
  );
}

function validOptionalBooleanFields(
  row: RecordValue,
  fields: readonly string[],
): boolean {
  return fields.every(
    (field) => row[field] === undefined || typeof row[field] === "boolean",
  );
}

function validFiniteNumberFields(
  row: RecordValue,
  fields: readonly string[],
): boolean {
  return fields.every((field) => isFiniteNumber(row[field]));
}

function validNonNegativeFiniteNumberFields(
  row: RecordValue,
  fields: readonly string[],
): boolean {
  return fields.every((field) => isFiniteNumber(row[field]) && row[field] >= 0);
}

function validOptionalSnapshotObject(
  value: unknown,
  numberFields: readonly string[],
  booleanFields: readonly string[] = [],
): boolean {
  if (value === undefined) return true;
  return (
    isRecord(value) &&
    validOptionalFiniteNumbers(value, numberFields) &&
    validOptionalBooleanFields(value, booleanFields)
  );
}

function validFdmMaterial(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.type === "string" &&
    validFiniteNumberFields(value, ["weightUsed", "costPerKg"]) &&
    validOptionalFiniteNumbers(value, [
      "purgeWeight",
      "density",
      "spoolEfficiency",
    ])
  );
}

function validResinMaterial(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.type === "string" &&
    validFiniteNumberFields(value, ["volumeUsedMl", "costPerLiter"]) &&
    validOptionalFiniteNumbers(value, [
      "density",
      "wasteMarginPercent",
      "weightUsed",
    ])
  );
}

function validPrintParameters(value: unknown): boolean {
  return (
    isRecord(value) &&
    validFiniteNumberFields(value, ["printTimeHours", "printerPowerWatts"]) &&
    validOptionalFiniteNumbers(value, [
      "energyCostPerKwh",
      "failureValue",
      "riskMultiplier",
      "heatUpTimeMinutes",
      "heatUpPowerPercent",
    ]) &&
    (value.failureMode === undefined ||
      value.failureMode === "none" ||
      value.failureMode === "percent" ||
      value.failureMode === "fixed")
  );
}

function validSalesParameters(value: unknown): boolean {
  if (value === undefined) return true;
  return (
    isRecord(value) &&
    validOptionalFiniteNumbers(value, [
      "packagingCost",
      "shippingCost",
      "taxPercent",
      "marketplaceFeePercent",
      "marketplaceFeeFixed",
      "profitMarginPercent",
    ]) &&
    (value.volumeDiscountOnPrice === undefined ||
      typeof value.volumeDiscountOnPrice === "boolean") &&
    (value.volumeDiscounts === undefined ||
      (Array.isArray(value.volumeDiscounts) &&
        value.volumeDiscounts.every(
          (discount) =>
            isRecord(discount) &&
            validFiniteNumberFields(discount, [
              "minQuantity",
              "discountPercent",
            ]),
        )))
  );
}

function validAmsSlots(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (slot) =>
        isRecord(slot) &&
        typeof slot.enabled === "boolean" &&
        typeof slot.materialType === "string" &&
        validFiniteNumberFields(slot, ["costPerKg", "weightUsedGrams"]) &&
        validOptionalFiniteNumbers(slot, [
          "purgeWeightGrams",
          "transitionPurgeGrams",
          "density",
          "spoolEfficiency",
        ]) &&
        (slot.color === undefined || typeof slot.color === "string") &&
        (slot.spoolId === undefined ||
          slot.spoolId === null ||
          typeof slot.spoolId === "string"),
    )
  );
}

export function isValidCalculationResult(
  value: unknown,
): value is CalculationResult {
  if (!isRecord(value)) return false;
  return (
    validNonNegativeFiniteNumberFields(value, ["totalCost", "sellPrice"]) &&
    validOptionalFiniteNumbers(value, [
      "materialCost",
      "energyCost",
      "machineCost",
      "hardwareCost",
      "consumablesCost",
      "laborCost",
      "softwareCost",
      "failureCost",
      "extrasCost",
      "postProcessingCost",
      "subtotal",
      "profit",
      "marketplaceFee",
      "taxAmount",
      "costPerGram",
      "costPerUnit",
      "unitWeight",
      "estimatedPrintTime",
      "targetMarginPercent",
      "breakEvenPrice",
      "actualMargin",
      "carbonFootprintGrams",
      "profitPerHour",
      "totalHoursForProfit",
    ])
  );
}

export function isValidCalculationSnapshot(
  value: unknown,
): value is CalculationSnapshot {
  if (!isRecord(value)) return false;
  const enabledSections = value.enabledSections;
  const postProcess = value.resinPostProcess;
  if (
    !isSafeNonNegativeInteger(value.timestamp) ||
    (value.type !== "fdm" && value.type !== "resin")
  ) {
    return false;
  }
  const fdmMaterialValid =
    value.type === "fdm"
      ? validFdmMaterial(value.fdmMaterial)
      : value.fdmMaterial === undefined || validFdmMaterial(value.fdmMaterial);
  const fdmPrintValid =
    value.type === "fdm"
      ? validPrintParameters(value.fdmPrintParams)
      : value.fdmPrintParams === undefined ||
        validPrintParameters(value.fdmPrintParams);
  const resinMaterialValid =
    value.type === "resin"
      ? validResinMaterial(value.resinMaterial)
      : value.resinMaterial === undefined ||
        validResinMaterial(value.resinMaterial);
  const resinPrintValid =
    value.type === "resin"
      ? validPrintParameters(value.resinPrintParams)
      : value.resinPrintParams === undefined ||
        validPrintParameters(value.resinPrintParams);

  return (
    (value.id === undefined || typeof value.id === "string") &&
    (value.summary === undefined || typeof value.summary === "string") &&
    (value.spoolId === undefined ||
      value.spoolId === null ||
      typeof value.spoolId === "string") &&
    (value.fdmAmsEnabled === undefined ||
      typeof value.fdmAmsEnabled === "boolean") &&
    (value.fdmAmsSlots === undefined || validAmsSlots(value.fdmAmsSlots)) &&
    fdmMaterialValid &&
    fdmPrintValid &&
    validOptionalSnapshotObject(value.fdmSlicerProfile, [
      "wallCount",
      "lineWidthMm",
      "topLayers",
      "bottomLayers",
      "layerHeightMm",
      "printSpeedMmPerS",
    ]) &&
    validOptionalSnapshotObject(value.fdmFilament, [
      "purgePercent",
      "filamentDiameterMm",
      "maxVolumetricSpeedMm3PerS",
    ]) &&
    validOptionalSnapshotObject(
      value.fdmMachine,
      ["machineCost", "depreciationMonths", "hoursPerMonth", "maintenanceCost"],
      ["enabled", "maintenanceEnabled"],
    ) &&
    validOptionalSnapshotObject(
      value.fdmHardware,
      ["nozzleCost", "nozzleLifespanKg", "bedAdhesionCost"],
      ["enabled", "nozzleEnabled", "bedEnabled"],
    ) &&
    validOptionalSnapshotObject(
      value.fdmFinishing,
      ["suppliesCost"],
      ["enabled"],
    ) &&
    validOptionalSnapshotObject(
      value.fdmLabor,
      ["setupTimeMinutes", "postProcessingTimeMinutes", "hourlyRate"],
      ["enabled"],
    ) &&
    validOptionalSnapshotObject(value.fdmExtras, ["extrasCost"]) &&
    validSalesParameters(value.fdmSales) &&
    validOptionalSnapshotObject(
      value.fdmOps,
      ["ppeCostPerPrint", "carbonIntensity"],
      ["enabled"],
    ) &&
    validOptionalSnapshotObject(
      value.fdmSoft,
      ["slicerMonthlyCost", "modelFileCost"],
      ["enabled"],
    ) &&
    validOptionalSnapshotObject(
      value.fixedCosts,
      ["monthlyCost", "monthlyPrintHours"],
      ["enabled"],
    ) &&
    resinMaterialValid &&
    resinPrintValid &&
    (postProcess === undefined ||
      (isRecord(postProcess) &&
        validOptionalBooleanFields(postProcess, [
          "washingEnabled",
          "curingEnabled",
        ]) &&
        validOptionalFiniteNumbers(postProcess, [
          "alcoholCostPerLiter",
          "alcoholVolumeLiters",
          "curingTimeMinutes",
          "curingPowerWatts",
        ]) &&
        (postProcess.washType === undefined ||
          postProcess.washType === "alcohol" ||
          postProcess.washType === "water"))) &&
    validOptionalSnapshotObject(
      value.resinMachine,
      ["machineCost", "depreciationMonths", "hoursPerMonth", "maintenanceCost"],
      ["enabled", "maintenanceEnabled"],
    ) &&
    validOptionalSnapshotObject(
      value.resinHardware,
      ["lcdCost", "lcdLifespanHours", "fepCost", "fepLifespanPrints"],
      ["enabled"],
    ) &&
    validOptionalSnapshotObject(
      value.resinLabor,
      ["setupTimeMinutes", "postProcessingTimeMinutes", "hourlyRate"],
      ["enabled"],
    ) &&
    validOptionalSnapshotObject(value.resinExtras, ["extrasCost"]) &&
    validSalesParameters(value.resinSales) &&
    validOptionalSnapshotObject(
      value.resinOps,
      ["ppeCostPerPrint", "carbonIntensity"],
      ["enabled"],
    ) &&
    validOptionalSnapshotObject(
      value.resinSoft,
      ["slicerMonthlyCost", "modelFileCost"],
      ["enabled"],
    ) &&
    (value.selectedPrinterId === undefined ||
      typeof value.selectedPrinterId === "string") &&
    (value.selectedMarketplaceId === undefined ||
      typeof value.selectedMarketplaceId === "string") &&
    (value.productName === undefined ||
      typeof value.productName === "string") &&
    (value.quantity === undefined || isFiniteNumber(value.quantity)) &&
    (value.infillPercent === undefined ||
      isFiniteNumber(value.infillPercent)) &&
    (value.targetMarginMode === undefined ||
      typeof value.targetMarginMode === "boolean") &&
    (enabledSections === undefined ||
      (isRecord(enabledSections) &&
        Object.values(enabledSections).every(
          (enabled) => typeof enabled === "boolean",
        ))) &&
    (value.results === undefined ||
      value.results === null ||
      isValidCalculationResult(value.results))
  );
}

export function isValidHistorySnapshotForRecord(
  snapshot: unknown,
  recordId: unknown,
  recordType: unknown,
): boolean {
  return (
    isValidCalculationSnapshot(snapshot) &&
    typeof recordId === "string" &&
    recordId.trim().length > 0 &&
    snapshot.type === recordType
  );
}
