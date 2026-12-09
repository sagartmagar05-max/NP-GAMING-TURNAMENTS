import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Camera, Upload, X } from 'lucide-react';
import { ProofCategory } from '../types';

export interface ProofSubmissionPayload {
  category: ProofCategory;
  referenceId: string;
  amountValue: number;
  amountLabel: string;
  notes: string;
  imageDataUrl: string;
  fileName: string;
}

interface ProofModalProps {
  isOpen: boolean;
  defaultCategory: ProofCategory;
  defaultRef: string;
  defaultAmount: string;
  onClose: () => void;
  onSubmit: (proof: ProofSubmissionPayload) => Promise<boolean> | boolean | void;
}

export const ProofModal: React.FC<ProofModalProps> = ({
  isOpen,
  defaultCategory,
  defaultRef,
  defaultAmount,
  onClose,
  onSubmit,
}) => {
  const [category, setCategory] = useState<ProofCategory>(defaultCategory);
  const [killsText, setKillsText] = useState('');
  const [fileData, setFileData] = useState<{ dataUrl: string; name: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFileData({ dataUrl: reader.result, name: file.name });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileData) return;
    setSubmitting(true);
    const parsedDefault = parseFloat(defaultAmount.replace(/[^\d.]/g, '') || '0');
    const parsedKills = Math.max(0, Math.floor(Number(killsText) || 0));
    const perKillOrDefault = Number.isNaN(parsedDefault) ? 0 : Math.max(0, parsedDefault);
    const numVal =
      category === 'Match Winning' && parsedKills > 0 && perKillOrDefault > 0
        ? Number((parsedKills * perKillOrDefault).toFixed(2))
        : perKillOrDefault;
    const notesText =
      category === 'Match Winning' && parsedKills > 0
        ? `${parsedKills} Kill(s) claimed · Win Success screenshot for Admin review`
        : `${category} screenshot verification`;
    const result = await onSubmit({
      category,
      referenceId: defaultRef.trim() || `REF-${Date.now().toString().slice(-6)}`,
      amountValue: numVal,
      amountLabel: numVal > 0 ? `₹${numVal.toFixed(2)}` : 'Screenshot Proof',
      notes: notesText,
      imageDataUrl: fileData.dataUrl,
      fileName: fileData.name,
    });
    setSubmitting(false);
    if (result !== false) {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <motion.form
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        onSubmit={handleSubmit}
        className="w-full sm:max-w-md bg-[#131629] border border-white/10 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-indigo-400" />
            <h3 className="text-base font-bold text-white">
              {category === 'Match Winning'
                ? `Win Success Proof (${defaultRef || 'Match'})`
                : 'Upload Screenshot Proof'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {(['Payment Deposit', 'Match Winning'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`min-h-[42px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                category === cat
                  ? 'bg-[#6D5DF6] border-[#8375FF] text-white'
                  : 'bg-[#0D0F20] border-white/8 text-slate-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {category === 'Match Winning' && (
          <div className="bg-[#0D0F20] border border-emerald-500/25 rounded-2xl p-3 space-y-2">
            <p className="text-xs text-emerald-200 leading-relaxed">
              Upload your match victory / kills screenshot. Admin will inspect your screenshot and add coins to your account.
            </p>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-300 whitespace-nowrap">
                Total Kills:
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={killsText}
                onChange={(e) => setKillsText(e.target.value)}
                placeholder="e.g. 2 (optional)"
                className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white font-mono focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>
        )}

        <label className="block border-2 border-dashed border-white/15 hover:border-indigo-400/60 rounded-2xl p-4 text-center cursor-pointer bg-[#0D0F20] transition-colors">
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFileChange(e.target.files?.[0])}
          />
          {fileData ? (
            <div className="space-y-2">
              <img
                src={fileData.dataUrl}
                alt="Proof preview"
                className="max-h-48 mx-auto rounded-xl object-contain"
              />
              <p className="text-xs text-emerald-300 truncate">{fileData.name}</p>
            </div>
          ) : (
            <div className="py-6 space-y-2">
              <Upload className="w-7 h-7 text-indigo-400 mx-auto" />
              <p className="text-sm font-medium text-white">Select Screenshot Image</p>
              <p className="text-xs text-slate-400">
                JPG, PNG, or WebP · Single-use only (no duplicate uploads)
              </p>
            </div>
          )}
        </label>

        <button
          type="submit"
          disabled={!fileData || submitting}
          className={`w-full min-h-[46px] rounded-xl font-semibold text-sm transition-colors ${
            fileData && !submitting
              ? 'bg-[#6D5DF6] hover:bg-[#5B4AE6] text-white'
              : 'bg-white/5 text-slate-500 border border-white/8 cursor-not-allowed'
          }`}
        >
          {submitting
            ? 'Submitting...'
            : category === 'Match Winning'
            ? 'Submit Kills Screenshot to Admin'
            : 'Submit Screenshot Proof'}
        </button>
      </motion.form>
    </div>
  );
};
