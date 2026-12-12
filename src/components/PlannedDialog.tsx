import { useState } from 'react';
import type { Category, Planned } from '../lib/types';
import { useStore } from '../store';
import { useUI } from '../ui';
import { Modal } from './common';
import { Icon } from './Icon';
import { confirmDialog } from './Confirm';
import { PlanEditor, planLabel } from './CategoryDialog';
import { inMonth, plansIn, purchasesOf, spendByCategory } from '../lib/data';
import { monthLabel, monthOf, todayISO } from '../lib/dates';
import { money } from '../lib/format';

interface Props {
  category: Category;
  onClose: () => void;
}

/** Planned purchases of one category in the month shown on the Budgets page: tick them off, add, edit or remove. */
export function PlannedDialog({ category: c, onClose }: Props) {
  const { data, update } = useStore();
  const ui = useUI();
  const { month } = ui;
  const thisMonth = monthOf(todayISO());
  const future = month > thisMonth;
  const closed = month < thisMonth;
  /** Id of the plan being edited, 'new' for one being added, or null. */
  const [editing, setEditing] = useState<string | null>(null);

  const rows = plansIn(data, month)
    .filter((p) => p.categoryId === c.id)
    .map((p) => {
      const bought = purchasesOf(data, p.id, month);
      return { p, bought, paid: bought.reduce((s, t) => s + t.amount, 0) };
    });
  const planned = rows.reduce((s, x) => s + x.p.amount, 0);
  const toBuy = rows.filter((x) => !x.bought.length).reduce((s, x) => s + x.p.amount, 0);
  const spent = spendByCategory(inMonth(data, month)).get(c.id) || 0;
  const wouldBeOver = c.budget > 0 && !closed && spent <= c.budget && spent + toBuy > c.budget;

  const save = (p: Planned) => {
    const plan = { ...p, categoryId: c.id };
    update((d) => ({
      ...d,
      planned: d.planned.some((x) => x.id === plan.id) ? d.planned.map((x) => (x.id === plan.id ? plan : x)) : [...d.planned, plan],
    }));
    setEditing(null);
    ui.toast(p.id === editing ? 'Plan updated' : 'Plan added');
  };

  const remove = async (p: Planned) => {
    const message = (p.repeat === 'monthly' ? 'It is removed from every month. ' : '') + 'Purchases you already marked as bought stay in your transactions.';
    if (!(await confirmDialog({ title: `Remove “${p.name}”?`, message, confirmLabel: 'Remove', danger: true }))) return;
    update((d) => ({ ...d, planned: d.planned.filter((x) => x.id !== p.id) }));
    ui.toast('Plan removed');
  };

  // The transaction dialog takes over; this one closes so the two don't stack.
  const buy = (p: Planned) => {
    onClose();
    ui.addTx('expense', undefined, { categoryId: c.id, amount: p.amount, description: p.name, plannedId: p.id });
  };

  return (
    <Modal title={`Planned in ${c.name}`} onClose={onClose} width={560}>
      <div className="plan-dialog">
        <div className="plan-summary">
          <span className="sub">{monthLabel(month)}</span>
          {rows.length > 0 && (
            <span className="plan-summary-nums">
              <span>
                <span className="sub">Planned</span> <strong>{money(planned)}</strong>
              </span>
              <span>
                <span className="sub">{closed ? 'Not bought' : 'Still to buy'}</span> <strong>{money(toBuy)}</strong>
              </span>
            </span>
          )}
        </div>

        {wouldBeOver && (
          <span className="plan-warn">
            <Icon name="alert" size={14} /> With what's still to buy you'd be {money(spent + toBuy - c.budget)} over your {money(c.budget)} limit
          </span>
        )}

        {rows.length === 0 && editing !== 'new' && (
          <p className="sub" style={{ margin: 0 }}>
            Nothing planned for {monthLabel(month)}. Add things you expect to buy, like gas or supplements, and tick them off when you do.
          </p>
        )}

        {rows.length > 0 && (
          <ul className="svc-list plan-list" aria-label={`Planned in ${c.name}`}>
            {rows.map(({ p, bought, paid }) =>
              editing === p.id ? (
                <li key={p.id} className="plan-editing">
                  <PlanEditor plan={p} onSave={save} onCancel={() => setEditing(null)} />
                </li>
              ) : (
                <li key={p.id} className={bought.length ? 'bought' : ''}>
                  {bought.length ? (
                    <button
                      type="button"
                      className="plan-row"
                      onClick={() => {
                        onClose();
                        ui.editTx(bought[0]);
                      }}
                      aria-label={`${p.name}: bought for ${money(paid)}. Edit the purchase`}
                      title="Bought. Click to edit the purchase"
                    >
                      <Icon name="check" size={15} strokeWidth={2.4} />
                      <span className="plan-text">
                        <span className="plan-name">{p.name}</span>
                        <span className="plan-meta">Bought · {planLabel(p)}</span>
                      </span>
                      <span className="plan-amt">{money(paid)}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="plan-row"
                      disabled={future}
                      onClick={() => buy(p)}
                      aria-label={`${p.name}, ${money(p.amount)} planned. Mark as bought`}
                      title={future ? 'You can mark it bought once the month starts' : 'Mark as bought: adds the purchase to your transactions'}
                    >
                      <span className="plan-box" aria-hidden="true" />
                      <span className="plan-text">
                        <span className="plan-name">{p.name}</span>
                        <span className="plan-meta">{planLabel(p)}</span>
                      </span>
                      <span className="plan-amt">{money(p.amount)}</span>
                    </button>
                  )}
                  <button type="button" className="icon-btn" aria-label={`Edit ${p.name}`} disabled={!!editing} onClick={() => setEditing(p.id)}>
                    <Icon name="edit" size={16} />
                  </button>
                  <button type="button" className="icon-btn" aria-label={`Remove ${p.name}`} disabled={!!editing} onClick={() => remove(p)}>
                    <Icon name="trash" size={16} />
                  </button>
                </li>
              )
            )}
          </ul>
        )}

        {editing === 'new' ? (
          <PlanEditor plan={null} onSave={save} onCancel={() => setEditing(null)} />
        ) : (
          <button type="button" className="btn btn-secondary" style={{ alignSelf: 'flex-start' }} disabled={!!editing} onClick={() => setEditing('new')}>
            <Icon name="plus" strokeWidth={2.2} /> Add planned purchase
          </button>
        )}
      </div>

      <div className="modal-foot">
        <button type="button" className="btn btn-dark btn-lg" onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
}
