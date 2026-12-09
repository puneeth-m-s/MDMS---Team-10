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

export interface SlabLine {
  from: number
  to: number | null
  units: number
  rate: number
  amount: number
}

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100

export function computeSlabBreakdown(units: number, tariff: Tariff): SlabLine[] {
  const used = Number.isFinite(units) && units > 0 ? units : 0
  const lines: SlabLine[] = []
  let previousLimit = 0
  for (const slab of tariff.slabs) {
    const limit = slab.upTo ?? Number.POSITIVE_INFINITY
    const inSlab = Math.min(Math.max(used - previousLimit, 0), limit - previousLimit)
    lines.push({
      from: previousLimit === 0 ? 0 : previousLimit + 1,
      to: slab.upTo,
      units: round2(inSlab),
      rate: slab.rate,
      amount: round2(inSlab * slab.rate),
    })
    previousLimit = limit
  }
  return lines
}

// Reverse-derives units from a legacy bill total when units === 0 and amount > 0.
function deriveUnitsFromTotal(total: number, tariff: Tariff, overdue: boolean): number {
  const lateFee = overdue ? tariff.lateFee : 0
  const beforeTax = Math.max(0, (total - lateFee) / (1 + tariff.taxRate))
  let remainingEnergy = Math.max(0, beforeTax - tariff.fixedCharge)
  let units = 0
  let previousLimit = 0

  for (const slab of tariff.slabs) {
    if (remainingEnergy <= 0) break
    const limit = slab.upTo ?? Number.POSITIVE_INFINITY
    const maxUnitsInSlab = limit - previousLimit
    const maxEnergyInSlab = maxUnitsInSlab * slab.rate
    if (remainingEnergy >= maxEnergyInSlab) {
      units += maxUnitsInSlab
      remainingEnergy -= maxEnergyInSlab
    } else {
      units += remainingEnergy / slab.rate
      remainingEnergy = 0
    }
    previousLimit = limit
  }

  return round2(units)
}

export function resolveBillBreakdown(
  bill: { units: number; amount: number; energyCharge: number; fixedCharge: number; tax: number; lateFee: number; status?: string },
  tariff: Tariff,
): { units: number; energyCharge: number; fixedCharge: number; tax: number; lateFee: number; total: number; slabs: SlabLine[] } {
  const overdue = bill.lateFee > 0 || bill.status === 'Overdue'
  const units = bill.units > 0 ? bill.units : bill.amount > 0 ? deriveUnitsFromTotal(bill.amount, tariff, overdue) : 0
  const calc = calculateBill(units, tariff, overdue)
  const slabs = computeSlabBreakdown(units, tariff)

  if (bill.units > 0 && (bill.energyCharge > 0 || bill.fixedCharge > 0)) {
    return {
      units: bill.units,
      energyCharge: bill.energyCharge,
      fixedCharge: bill.fixedCharge,
      tax: bill.tax,
      lateFee: bill.lateFee,
      total: bill.amount,
      slabs,
    }
  }

  return {
    units,
    energyCharge: calc.energyCharge,
    fixedCharge: calc.fixedCharge,
    tax: calc.tax,
    lateFee: calc.lateFee,
    total: bill.amount > 0 ? bill.amount : calc.total,
    slabs,
  }
}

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