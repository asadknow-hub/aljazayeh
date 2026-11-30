import { DeliveryRegister } from "@/components/deliveries/delivery-register";
import { MonthToolbar } from "@/components/documents/month-toolbar";
import { can } from "@/lib/access/access";
import { isIsoMonth } from "@/lib/datetime/calendar";
import { appDateValue } from "@/lib/datetime/format";
import { listDeliveriesForUser } from "@/lib/deliveries/queries";
import { firstParam, loadOrgPage } from "@/lib/org/page";

export const instant = false;

/** The month's courier and document register: on screen as it prints. */
export default async function DeliveryRegisterPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgCode: string }>;
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  const { session, org } = await loadOrgPage(
    (await params).orgCode,
    can.useReception,
  );

  const requested = firstParam((await searchParams).month);
  const month = isIsoMonth(requested) ? requested : appDateValue().slice(0, 7);
  const deliveries = (await listDeliveriesForUser(session.userId, org.code))
    .filter(
      (item) => appDateValue(new Date(item.loggedAt)).slice(0, 7) === month,
    )
    .reverse();

  return (
    <main className="flex-1 p-4 sm:p-6 print:p-0">
      <MonthToolbar
        title="Courier Register"
        basePath={`/${org.code}/reception/deliveries`}
        backHref={`/${org.code}/reception?section=deliveries`}
        month={month}
      />
      <div className="card overflow-x-auto p-3 print:overflow-visible print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <DeliveryRegister
          companyName={org.name}
          month={month}
          deliveries={deliveries}
        />
      </div>
    </main>
  );
}
