import { prisma } from "@/lib/db";

/** Keep a vehicle's mileage on file current: raise it to the highest reading seen, never lower it. */
export async function bumpVehicleMileage(vehicleId: string, ...readings: (number | null | undefined)[]) {
  const top = Math.max(...readings.filter((n): n is number => typeof n === "number" && n > 0 && n < 2_000_000), 0);
  if (!top) return;
  await prisma.vehicle.updateMany({ where: { id: vehicleId, OR: [{ mileage: null }, { mileage: { lt: top } }] }, data: { mileage: top } });
}
