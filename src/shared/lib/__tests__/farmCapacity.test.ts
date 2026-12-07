import { describe, expect, it } from "vitest";
import {
  computeFarmCapacity,
  type FarmPrinterInput,
} from "@/shared/lib/farmCapacity";

const FLEET: FarmPrinterInput[] = [
  {
    id: "p1",
    name: "Bambu Lab A1",
    brand: "Bambu Lab",
    technology: "fdm",
    power: 150,
    maintenancePerHour: 1.5,
    status: "idle",
    assignedToJob: true,
  },
  {
    id: "p2",
    name: "Bambu Lab P1S",
    brand: "Bambu Lab",
    technology: "fdm",
    power: 180,
    maintenancePerHour: 2.0,
    status: "printing",
    assignedToJob: true,
  },
  {
    id: "p3",
    name: "Creality K1",
    brand: "Creality",
    technology: "fdm",
    power: 220,
    maintenancePerHour: 1.8,
    status: "maintenance",
    assignedToJob: true,
  },
];

describe("computeFarmCapacity (Phase 7e)", () => {
  it("computes plates, parallel wall hours, and business days across available printers", () => {
    const result = computeFarmCapacity({
      batchQuantity: 25,
      partsPerPlate: 5,
      platePrintHours: 4,
      prepMinutesPerPlate: 0,
      dailyShiftHours: 8,
      printers: FLEET,
    });

    // 25 units / 5 per plate = 5 plates
    expect(result.totalPlates).toBe(5);
    // p3 is in maintenance, so 2 printers run in parallel (3 plates + 2 plates)
    expect(result.fleetSummary).toEqual({
      total: 3,
      idle: 1,
      printing: 1,
      maintenance: 1,
      available: 2,
      assigned: 2,
    });
    expect(result.totalMachineHours).toBe(20);
    // Max 3 plates on 1 printer * 4h = 12h wall time
    expect(result.parallelWallHours).toBe(12);
    // 12h / 8h shift = 2 business days
    expect(result.estimatedBusinessDays).toBe(2);
    expect(result.dailyCapacityHours).toBe(16);

    const p1 = result.allocations.find((a) => a.id === "p1");
    const p2 = result.allocations.find((a) => a.id === "p2");
    const p3 = result.allocations.find((a) => a.id === "p3");
    expect(p1?.assignedPlates).toBe(3);
    expect(p2?.assignedPlates).toBe(2);
    expect(p3?.assignedPlates).toBe(0);
    expect(p3?.assignedToJob).toBe(false);
  });

  it("reduces lead time when daily shift increases from 8h to 24h", () => {
    const shift8 = computeFarmCapacity({
      batchQuantity: 20,
      partsPerPlate: 2,
      platePrintHours: 3,
      prepMinutesPerPlate: 30,
      dailyShiftHours: 8,
      printers: FLEET,
    });
    const shift24 = computeFarmCapacity({
      batchQuantity: 20,
      partsPerPlate: 2,
      platePrintHours: 3,
      prepMinutesPerPlate: 30,
      dailyShiftHours: 24,
      printers: FLEET,
    });

    expect(shift8.totalPlates).toBe(10);
    expect(shift8.cycleHoursPerPlate).toBe(3.5);
    expect(shift8.parallelWallHours).toBe(17.5);
    expect(shift8.estimatedBusinessDays).toBe(3);
    expect(shift24.estimatedBusinessDays).toBe(1);
  });

  it("returns null estimatedBusinessDays when no printers are available or assigned", () => {
    const result = computeFarmCapacity({
      batchQuantity: 10,
      partsPerPlate: 2,
      platePrintHours: 2,
      prepMinutesPerPlate: 0,
      dailyShiftHours: 8,
      printers: FLEET.map((p) => ({ ...p, status: "maintenance" })),
    });

    expect(result.fleetSummary.available).toBe(0);
    expect(result.fleetSummary.assigned).toBe(0);
    expect(result.estimatedBusinessDays).toBeNull();
    expect(result.parallelWallHours).toBe(0);
  });
});
