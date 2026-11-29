// Past Questions: AI review of one of the user's answers, in a modal.
import { useEffect, useState } from 'react';
import { X, ChevronDown, ChevronUp } from 'lucide-react';
import AIFeedbackPanel from './AIFeedbackPanel';

interface AIFeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  answerId: string;
  questionId: string;
  questionTitle: string;
  questionDescription: string;
  userAnswer: string;
}

export default function AIFeedbackModal({ isOpen, onClose, answerId, questionTitle, userAnswer }: AIFeedbackModalProps) {
  const [showAnswer, setShowAnswer] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`AI review: ${questionTitle}`}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b bg-white px-6 py-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-purple-600">AI review</p>
            <h2 className="text-lg font-semibold text-gray-900">{questionTitle}</h2>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div className="rounded-xl border border-gray-200">
            <button
              onClick={() => setShowAnswer((s) => !s)}
              className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium text-gray-700"
            >
              Your solution
              {showAnswer ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showAnswer && (
              <p className="whitespace-pre-wrap border-t px-4 py-3 text-sm leading-relaxed text-gray-800">{userAnswer}</p>
            )}
          </div>

          <AIFeedbackPanel answerId={answerId} userAnswer={userAnswer} />
        </div>
      </div>
    </div>
  );
}
