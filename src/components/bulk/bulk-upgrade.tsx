import { UpgradeState } from "@/components/account/shared";

export function BulkUpgrade({ canManage }: { canManage: boolean }) {
  return (
    <UpgradeState
      title="Trimite același document la sute de oameni, dintr-o listă"
      description="Un șablon + o listă = câte un plic separat pentru fiecare rând. Fiecare semnatar primește propriul link, iar tu urmărești totul dintr-un singur loc."
      points={[
        "Import din CSV sau Excel, cu verificare rând cu rând înainte de trimitere",
        "Până la 500 de plicuri per trimitere, create automat",
        "Progres în timp real și lista erorilor, descărcabilă",
      ]}
      canManage={canManage}
    />
  );
}
