// Pure billing calculation. The tariff is passed in, so the same function serves the estimate on the
// dashboard and the tests. The server has the same calculation (BillCalculator.cs) for real bills.

export interface TariffSlab { upTo: number | null; rate: number } // upTo = cumulative limit in units; null = no limit
export interface Tariff { slabs: TariffSlab[]; fixedCharge: number; taxRate: number; lateFee: number }

export interface BillBreakdown {
  units: number
  energyCharge: number
  fixedCharge: number
  tax: number
  lateFee: number
  total: number
}

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100

export function calculateBill(units: number, tariff: Tariff, overdue = false): BillBreakdown {
  const used = Number.isFinite(units) && units > 0 ? units : 0

  let energy = 0
  let previousLimit = 0
  for (const slab of tariff.slabs) {
    const limit = slab.upTo ?? Number.POSITIVE_INFINITY
    const inSlab = Math.min(Math.max(used - previousLimit, 0), limit - previousLimit)
    energy += inSlab * slab.rate
    previousLimit = limit
  }

  const beforeTax = energy + tariff.fixedCharge
  const tax = beforeTax * tariff.taxRate
  const lateFee = overdue ? tariff.lateFee : 0

  // Each part is rounded for display; the total is rounded once at the end from the unrounded sum.
  return {
    units: used,
    energyCharge: round2(energy),
    fixedCharge: round2(tariff.fixedCharge),
    tax: round2(tax),
    lateFee,
    total: round2(beforeTax + tax + lateFee),
  }
}