import { Armchair, Backpack, Crown, Footprints, Lamp, Leaf, Shirt } from 'lucide-react';
import { useState } from 'react';
import type { MessageKey } from '@the-simsis/game-config';
import { useTranslation } from '../../state/useGameStore';
import { DemoNotice } from '../components/DemoNotice';
import { GemBalance } from '../components/GemBalance';
import { SHOP_ITEMS, type ShopCategory, type ShopIcon } from '../data';

const TABS: readonly { id: ShopCategory; labelKey: MessageKey }[] = [
  { id: 'clothing', labelKey: 'shop.tab.clothing' },
  { id: 'furniture', labelKey: 'shop.tab.furniture' },
  { id: 'accessories', labelKey: 'shop.tab.accessories' },
];

function ShopItemIcon({ icon }: { icon: ShopIcon }) {
  switch (icon) {
    case 'hoodie':
      return <Shirt size={26} aria-hidden="true" />;
    case 'sneakers':
      return <Footprints size={26} aria-hidden="true" />;
    case 'plant':
      return <Leaf size={26} aria-hidden="true" />;
    case 'lamp':
      return <Lamp size={26} aria-hidden="true" />;
    case 'cap':
      return <Crown size={26} aria-hidden="true" />;
    case 'bag':
      return <Backpack size={26} aria-hidden="true" />;
    default:
      return <Armchair size={26} aria-hidden="true" />;
  }
}

export function ShopPanel() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<ShopCategory>('clothing');
  const items = SHOP_ITEMS.filter((item) => item.category === activeTab);

  return (
    <div className="shop-panel">
      <GemBalance />
      <DemoNotice textKey="shop.demo" />
      <div className="tab-row" role="group" aria-label={t('shop.title')}>
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className="tab-button"
            aria-pressed={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
          >
            {t(tab.labelKey)}
          </button>
        ))}
      </div>

      <div className="shop-grid">
        {items.map((item) => (
          <article key={item.id} className={`shop-card shop-card--${item.category}`}>
            <div className="shop-card__art">
              <ShopItemIcon icon={item.icon} />
            </div>
            <h3 className="shop-card__name">{t(item.nameKey)}</h3>
            {item.owned ? <span className="badge badge--sage">{t('shop.owned')}</span> : null}
          </article>
        ))}
      </div>

      <p className="panel-notice" role="note">
        {t('shop.soon')}
      </p>
    </div>
  );
}
