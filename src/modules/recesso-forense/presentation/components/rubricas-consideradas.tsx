"use client";

import { useState } from "react";
import { ListChecks } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import {
  moeda,
  type BaseFolha,
} from "../../application/services/folha-recesso";

export function RubricasConsideradas({
  servidor,
  periodo,
  base,
}: {
  servidor: string;
  periodo: string;
  base: BaseFolha | null | undefined;
}) {
  const [aberto, abrir] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-haspopup="dialog"
        leftIcon={<ListChecks className="size-4" aria-hidden />}
        onClick={() => abrir(true)}
      >
        Rubricas Consideradas
      </Button>
      <Modal
        open={aberto}
        onOpenChange={abrir}
        title="Rubricas Consideradas"
        description={servidor + " · " + periodo}
        className="max-h-[90dvh] overflow-y-auto"
      >
        <p className="mb-3 text-sm font-medium">
          SARH · Base de horas extras 114050 e retribuições FC/CJ
        </p>
        {base ? (
          <>
            <p className="mb-3 text-sm text-muted-foreground">
              {base.descricao}
            </p>
            <table className="w-full text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  <th scope="col" className="p-2">
                    Código
                  </th>
                  <th scope="col" className="py-2">
                    Rubrica
                  </th>
                  <th scope="col" className="p-2 text-right">
                    Valor
                  </th>
                </tr>
              </thead>
              <tbody>
                {base.rubricas.map((r, i) => (
                  <tr key={r.codigo + "-" + i} className="border-b">
                    <td className="p-2 tabular-nums">{r.codigo}</td>
                    <td className="py-2 [overflow-wrap:anywhere]">
                      {r.descricao}
                    </td>
                    <td className="p-2 text-right tabular-nums">
                      {moeda(r.centavos)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-muted font-semibold">
                <tr>
                  <th scope="row" colSpan={2} className="p-2">
                    Base de cálculo
                  </th>
                  <td className="p-2 text-right tabular-nums">
                    {moeda(base.centavos)}
                  </td>
                </tr>
              </tfoot>
            </table>
            <p className="mt-3 text-xs text-muted-foreground">
              A pecúnia prevista depende das horas computadas, do divisor e do
              adicional do recesso.
            </p>
          </>
        ) : (
          <p className="rounded-md bg-muted p-3 text-sm" role="status">
            {base === null
              ? "Nenhuma rubrica da base foi encontrada na folha ordinária desta competência. A folha pode ainda não estar disponível."
              : "Não foi possível consultar a base completa no SARH. Verifique a função vigente, a modalidade e a tabela mensal antes de calcular."}
          </p>
        )}
      </Modal>
    </>
  );
}
