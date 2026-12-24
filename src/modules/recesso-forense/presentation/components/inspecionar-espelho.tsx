"use client";
import { SearchableSelect } from "@/components/ui";
import { useRouter } from "next/navigation";
export function InspecionarEspelho({
  id,
  opcoes,
  atual,
}: {
  id: string;
  opcoes: { value: string; label: string }[];
  atual: string;
}) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-[var(--card)] p-4 text-sm">
      <label htmlFor="inspecao-servidor">
        <strong className="block text-[#002f6c] dark:text-blue-200">
          Inspecionar espelho de servidor convocado
        </strong>
        <span className="text-xs">
          Pesquise por nome ou matrícula. A consulta de outro servidor é somente
          leitura.
        </span>
      </label>
      <div className="w-full sm:w-96">
        <SearchableSelect
          id="inspecao-servidor"
          value={atual}
          name="servidor"
          options={opcoes}
          placeholder="Selecione o servidor"
          searchPlaceholder="Nome ou matrícula"
          onValueChange={(value) => {
            if (value && value !== atual)
              router.push(
                "/recesso-forense/" + id + "/espelho?servidor=" + value,
              );
          }}
        />
      </div>
    </div>
  );
}
