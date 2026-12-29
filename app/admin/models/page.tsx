'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { MODEL_REGISTRY } from '@/lib/models/registry';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { adminFetch } from '../components/admin-fetch';

export default function AdminModelsPage() {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(MODEL_REGISTRY[0]?.id || '');
  const [records, setRecords] = useState<Array<Record<string, unknown>>>([]);
  const [recordError, setRecordError] = useState('');
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MODEL_REGISTRY.filter((model) =>
      `${model.id} ${model.label} ${model.table} ${model.description}`.toLowerCase().includes(q)
    );
  }, [query]);
  const model = MODEL_REGISTRY.find((row) => row.id === selected) || visible[0];

  useEffect(() => {
    if (!model?.id) return;
    void adminFetch('list-model-records', { modelId: model.id }).then(async (res) => {
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setRecords([]);
        setRecordError((json as { error?: string }).error || 'Live records could not be loaded');
        return;
      }
      setRecordError('');
      setRecords(((json as { records?: Array<Record<string, unknown>> }).records || []) as Array<Record<string, unknown>>);
    });
  }, [model?.id]);

  const deskModelRecords = useAutoDesk(records, 'model-records', { source: records });
  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Model registry"
        description="Code-level IR models for every managed entity. Fields, relations, permissions, and desks are defined here so customizations start from code, not hardcoded screens."
        breadcrumbs={[{ href: '/admin/overview/', label: 'Admin' }, { label: 'Models' }]}
      />
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search model id, table, or label"
        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
      />
      <div className="grid lg:grid-cols-[280px_minmax(0,1fr)] gap-4">
        <ul className="rounded-lg border border-border divide-y divide-border max-h-[70vh] overflow-y-auto">
          {visible.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                className={`w-full text-left px-3 py-2 text-sm ${model?.id === row.id ? 'bg-muted/40' : ''}`}
                onClick={() => setSelected(row.id)}
              >
                <div className="font-medium">{row.label}</div>
                <div className="font-mono text-[11px] text-muted-foreground">{row.id}</div>
              </button>
            </li>
          ))}
        </ul>
        {model ? (
          <section className="rounded-lg border border-border p-4 space-y-3">
            <div>
              <h2 className="text-lg font-semibold">{model.label}</h2>
              <p className="text-sm text-muted-foreground">{model.description}</p>
              <p className="font-mono text-xs mt-1">{model.id} · {model.table}</p>
            </div>
            <p className="text-xs text-muted-foreground">
              Surfaces: {model.surfaces.join(', ')} · read {model.permissions.read} · write {model.permissions.write}
            </p>
            {model.href?.admin ? (
              <Link href={model.href.admin} className="text-sm underline">Open desk</Link>
            ) : null}
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1">Field</th>
                  <th>Type</th>
                  <th>Relation</th>
                </tr>
              </thead>
              <tbody>
                {model.fields.map((field) => (
                  <tr key={field.name} className="border-t border-border">
                    <td className="py-1 font-mono text-xs">{field.name}</td>
                    <td>{field.type}{field.required ? ' *' : ''}</td>
                    <td className="text-xs text-muted-foreground">
                      {field.relation ? `${field.relation.model}.${field.relation.field}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div>
              <h3 className="text-sm font-semibold mb-2">Live records</h3>
              {recordError ? <p className="text-xs text-red-400">{recordError}</p> : null}
              {records.length ? (
                <>
                <AutoToolbar desk={deskModelRecords} />
                <ul className="text-xs space-y-1">
                  {deskModelRecords.visible.map((row) => (
                    <li key={String(row.id || JSON.stringify(row).slice(0, 40))} className="font-mono">
                      {String(row[model.recName] || row.email || row.id || 'record')}
                    </li>
                  ))}
                </ul>
                <DeskPager desk={deskModelRecords} />
                </>
              ) : (
                <p className="text-xs text-muted-foreground">No live rows in this table yet.</p>
              )}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
