import { Sparkles } from 'lucide-react';
import '@/app/gift-creation-animation.css';

export default function GiftCreationAnimation() {
  return (
    <div className="gift-creation-celebration" aria-hidden="true">
      <Sparkles size={27} />
      <Sparkles size={18} />
      <Sparkles size={22} />
      <Sparkles size={14} />
      <Sparkles size={16} />
      <Sparkles size={12} />
      <span className="gift-creation-halo" />
    </div>
  );
}
