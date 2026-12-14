import { useMemo } from "react";
import { useCol } from "./localdb";
import { computeAlerts, type Data } from "./alerts";
import { useSession } from "./session";

export function useData(): Data & { stock_moves: ReturnType<typeof useCol>; expenses: ReturnType<typeof useCol>; attachments: ReturnType<typeof useCol> } {
  const animals = useCol("animals");
  const owners = useCol("owners");
  const visits = useCol("visits");
  const vaccinations = useCol("vaccinations");
  const prescriptions = useCol("prescriptions");
  const invoices = useCol("invoices");
  const payments = useCol("payments");
  const products = useCol("products");
  const stock_moves = useCol("stock_moves");
  const expenses = useCol("expenses");
  const attachments = useCol("attachments");
  return { animals, owners, visits, vaccinations, prescriptions, invoices, payments, products, stock_moves, expenses, attachments };
}

export function useAlerts() {
  const d = useData();
  const days = useSession().me.clinic?.expiry?.days ?? 30;
  return useMemo(() => computeAlerts(d, days), [d.animals, d.owners, d.visits, d.vaccinations, d.prescriptions, d.invoices, d.payments, d.products, days]); // eslint-disable-line react-hooks/exhaustive-deps
}
