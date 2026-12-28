import type { Batch, Order } from "../v2-bindings";
import { fulfillmentSummary } from "../domain/fulfillment";

export function FulfillmentSummary({ order, batches }: { order: Order; batches: Batch[] }) {
  const summary = fulfillmentSummary(order, batches);
  if (!summary) return <p role="status">Quantity summary unavailable. Refresh the contract state.</p>;
  return <section className="panel fulfillment-summary" aria-label="Order quantity breakdown">
    <div className="fulfillment-heading">
      <h2>Every unit accounted for</h2>
      <span>{summary.total.toString()} total {summary.total === 1n ? "unit" : "units"}</span>
    </div>
    <div className="fulfillment-track" aria-hidden="true">
      {summary.segments.filter(s => s.quantity > 0n).map(s =>
        <span key={s.key} className={`fulfillment-${s.key}`} style={{ width: `${s.percent}%` }} />)}
    </div>
    <dl className="fulfillment-legend">
      {summary.segments.map(s => <div key={s.key}>
        <dt><span aria-hidden="true" className={`fulfillment-dot fulfillment-${s.key}`} />{s.label}</dt>
        <dd>{s.quantity.toString()}</dd>
      </div>)}
    </dl>
    <p className="tiny">Each unit appears once. Unresolved delivery includes damaged, missing or awaiting units outside a dispute. An award closes a dispute without confirming usable goods. Money totals above show the actual settlement.</p>
  </section>;
}
