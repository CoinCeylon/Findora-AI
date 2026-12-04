import React, { useState, useEffect, useCallback } from 'react';
import {
  Star,
  CheckCircle2,
  Pencil,
  Trash2,
  AlertCircle,
  MessageSquare,
  ShieldCheck,
  Loader2
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import { MarketplaceService } from '../services/marketplaceService';
import { ListingReview, ReviewListingType, ReviewSummary } from '../types';

interface ListingReviewsSectionProps {
  listingType: ReviewListingType;
  listingId: string;
  listingTitle: string;
  initialAverageRating?: number | null;
  initialReviewCount?: number;
  onSummaryChange?: (summary: ReviewSummary) => void;
}

const EMPTY_SUMMARY: ReviewSummary = {
  averageRating: null,
  reviewCount: 0,
  breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
};

const formatReviewDate = (iso: string) => {
  try {
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return '';
    return dt.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  } catch {
    return '';
  }
};

export const StarRatingRow: React.FC<{
  rating: number;
  size?: 'sm' | 'md' | 'lg';
}> = ({ rating, size = 'sm' }) => {
  const dim = size === 'lg' ? 'w-5 h-5' : size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const rounded = Math.round(rating);
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`${rating.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${dim} ${
            star <= rounded
              ? 'fill-amber-400 text-amber-500'
              : 'fill-transparent text-[#31372B]/20'
          }`}
          aria-hidden="true"
        />
      ))}
    </div>
  );
};

export const ListingReviewsSection: React.FC<ListingReviewsSectionProps> = ({
  listingType,
  listingId,
  listingTitle,
  initialAverageRating = null,
  initialReviewCount = 0,
  onSummaryChange
}) => {
  const { currentUser, setActiveView, updateListingRatingSummary } = useApp();
  const { confirmAction } = useFeedback();

  const [reviews, setReviews] = useState<ListingReview[]>([]);
  const [summary, setSummary] = useState<ReviewSummary>(() => ({
    averageRating: initialAverageRating ?? null,
    reviewCount: initialReviewCount ?? 0,
    breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  }));
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Create form state
  const [newRating, setNewRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [newTitle, setNewTitle] = useState('');
  const [newComment, setNewComment] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Inline Edit state
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [editRating, setEditRating] = useState<number>(5);
  const [editTitle, setEditTitle] = useState('');
  const [editComment, setEditComment] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Delete state
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const applySummaryUpdate = useCallback((nextSummary: ReviewSummary) => {
    setSummary(nextSummary);
    updateListingRatingSummary(listingType, listingId, {
      averageRating: nextSummary.averageRating,
      reviewCount: nextSummary.reviewCount
    });
    onSummaryChange?.(nextSummary);
  }, [listingType, listingId, updateListingRatingSummary, onSummaryChange]);

  const loadReviews = useCallback(async () => {
    if (!listingId) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await MarketplaceService.fetchReviews(listingType, listingId);
      setReviews(data.reviews);
      applySummaryUpdate(data.summary);
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load customer reviews.');
      setReviews([]);
    } finally {
      setIsLoading(false);
    }
  }, [listingType, listingId, applySummaryUpdate]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const ownReview = currentUser
    ? reviews.find((r) => r.userId === currentUser.id) || null
    : null;

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);

    if (!currentUser) {
      setSubmitError('Please sign in to submit a review.');
      return;
    }
    if (newRating < 1 || newRating > 5) {
      setSubmitError('Please select a star rating from 1 to 5.');
      return;
    }
    const trimmedComment = newComment.trim();
    if (trimmedComment.length < 3) {
      setSubmitError('Please write a comment of at least 3 characters.');
      return;
    }
    if (trimmedComment.length > 2000) {
      setSubmitError('Comment must be 2000 characters or less.');
      return;
    }
    if (newTitle.trim().length > 120) {
      setSubmitError('Review title must be 120 characters or less.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await MarketplaceService.createReview({
        listingType,
        listingId,
        rating: newRating,
        title: newTitle.trim() || undefined,
        comment: trimmedComment
      });
      setReviews((prev) => [res.review, ...prev.filter((r) => r.id !== res.review.id)]);
      applySummaryUpdate(res.summary || EMPTY_SUMMARY);
      setNewRating(0);
      setNewTitle('');
      setNewComment('');
      setSubmitSuccess('Your review has been published.');
    } catch (err: any) {
      setSubmitError(err?.message || 'Unable to publish review.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const startEditing = (review: ListingReview) => {
    setEditingReviewId(review.id);
    setEditRating(review.rating);
    setEditTitle(review.title || '');
    setEditComment(review.comment);
    setEditError(null);
    setActionError(null);
  };

  const handleSaveEdit = async (reviewId: string) => {
    setEditError(null);
    if (editRating < 1 || editRating > 5) {
      setEditError('Please choose a rating between 1 and 5 stars.');
      return;
    }
    const trimmed = editComment.trim();
    if (trimmed.length < 3) {
      setEditError('Comment must be at least 3 characters.');
      return;
    }
    if (trimmed.length > 2000) {
      setEditError('Comment must be 2000 characters or less.');
      return;
    }

    setIsSavingEdit(true);
    try {
      const res = await MarketplaceService.updateReview(reviewId, {
        rating: editRating,
        title: editTitle.trim() || undefined,
        comment: trimmed
      });
      setReviews((prev) => prev.map((r) => (r.id === reviewId ? res.review : r)));
      applySummaryUpdate(res.summary || EMPTY_SUMMARY);
      setEditingReviewId(null);
      setSubmitSuccess('Your review was updated.');
    } catch (err: any) {
      setEditError(err?.message || 'Unable to save review changes.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteReview = (rev: ListingReview) => {
    setActionError(null);
    void confirmAction({
      title: 'Delete your review?',
      itemName: rev.title || `${rev.rating}/5 rating for ${listingTitle}`,
      description: 'Deleting your review removes your comment and updates the overall listing rating.',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      processingLabel: 'Deleting review...',
      tone: 'danger',
      successTitle: 'Review Deleted',
      successMessage: 'Your review was deleted.',
      onConfirm: async () => {
        setIsDeletingId(rev.id);
        try {
          const res = await MarketplaceService.deleteReview(rev.id);
          setReviews((prev) => prev.filter((r) => r.id !== rev.id));
          applySummaryUpdate(res.summary || EMPTY_SUMMARY);
          setSubmitSuccess('Your review was deleted.');
        } finally {
          setIsDeletingId(null);
        }
      }
    });
  };

  const totalCount = summary.reviewCount;
  const avgDisplay = totalCount > 0 && summary.averageRating != null
    ? summary.averageRating.toFixed(1)
    : null;

  return (
    <section
      id="reviews-section"
      className="findora-glass rounded-2xl p-5 sm:p-6 lg:p-8 space-y-6 text-[#31372B]"
      aria-labelledby="listing-reviews-heading"
    >
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-1">
        <div>
          <h2 id="listing-reviews-heading" className="font-editorial text-xl sm:text-2xl font-bold text-[#31372B]">
            Customer Ratings &amp; Reviews
          </h2>
          <p className="text-xs text-[#5C6355] mt-0.5">
            Feedback from Findora members for {listingTitle}
          </p>
        </div>

        <div className="text-xs font-mono text-[#5C6355] tabular-nums">
          {totalCount === 0
            ? 'No ratings yet'
            : `${avgDisplay} / 5.0 · ${totalCount} ${totalCount === 1 ? 'review' : 'reviews'}`}
        </div>
      </div>

      {/* Top Grid: Rating Breakdown + Write Review Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Rating Summary & Breakdown */}
        <div className="lg:col-span-5 glass-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-4">
            <div className="text-center px-4 py-3 rounded-2xl bg-[#FAF7EE]/45 shrink-0">
              <div className="text-3xl sm:text-4xl font-bold text-[#31372B] font-mono tabular-nums leading-none">
                {avgDisplay ?? '—'}
              </div>
              <div className="mt-2 flex justify-center">
                <StarRatingRow rating={summary.averageRating ?? 0} size="sm" />
              </div>
              <div className="text-xs text-[#5C6355] mt-1 tabular-nums">
                {totalCount} {totalCount === 1 ? 'rating' : 'ratings'}
              </div>
            </div>

            <div className="flex-1 space-y-1.5">
              {([5, 4, 3, 2, 1] as const).map((starLevel) => {
                const countForLevel = summary.breakdown?.[starLevel] ?? 0;
                const pct = totalCount > 0 ? Math.round((countForLevel / totalCount) * 100) : 0;
                return (
                  <div key={starLevel} className="flex items-center gap-2 text-xs">
                    <span className="w-7 text-right font-mono text-[#31372B] tabular-nums shrink-0">
                      {starLevel}★
                    </span>
                    <div className="flex-1 h-2 bg-[#E8DEC8]/50 shadow-[inset_0_1px_2px_rgba(49,55,43,0.12)] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#F95C4B] rounded-full transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right font-mono text-xs text-[#5C6355] tabular-nums shrink-0">
                      {countForLevel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Review Submission / Auth Prompt */}
        <div className="lg:col-span-7 glass-surface rounded-2xl p-5">
          {!currentUser ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-[#31372B]">Share your experience</h3>
                <p className="text-xs text-[#5C6355] leading-relaxed">
                  Sign in with your Findora account to submit a star rating and written review.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('auth')}
                className="min-h-[40px] px-4 py-2 findora-btn-coral text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                Sign In to Review
              </button>
            </div>
          ) : ownReview ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#31372B] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#C93B2B]" />
                  <span>You reviewed this {listingType}</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startEditing(ownReview)}
                    className="min-h-[36px] px-3 py-1.5 glass-btn-secondary text-[#31372B] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Review</span>
                  </button>
                </div>
              </div>
              <p className="text-xs text-[#5C6355]">
                Only one review per member is permitted per listing. You can update or remove your review below anytime.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmitReview} className="space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#31372B]">Write a Review</h3>
                <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = star <= (hoverRating || newRating);
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setNewRating(star)}
                        onMouseEnter={() => setHoverRating(star)}
                        onMouseLeave={() => setHoverRating(0)}
                        className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-[#E8DEC8]/45 transition-colors cursor-pointer"
                        aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
                        aria-checked={newRating === star}
                        role="radio"
                      >
                        <Star
                          className={`w-5 h-5 transition-colors ${
                            active ? 'fill-amber-400 text-amber-500' : 'fill-transparent text-[#5C6355]/50'
                          }`}
                        />
                      </button>
                    );
                  })}
                  <span className="ml-1.5 text-xs font-mono text-[#5C6355] tabular-nums">
                    {newRating > 0 ? `${newRating}/5` : 'Select'}
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="review-title-input" className="block text-xs font-semibold text-[#31372B] mb-1.5">
                  Headline (Optional)
                </label>
                <input
                  id="review-title-input"
                  type="text"
                  maxLength={120}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Summarize your experience in a few words"
                  className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="review-comment-input" className="text-xs font-semibold text-[#31372B]">
                    Your Review <span className="text-red-600">*</span>
                  </label>
                  <span className="text-xs font-mono text-[#5C6355] tabular-nums">
                    {newComment.trim().length} / 2000
                  </span>
                </div>
                <textarea
                  id="review-comment-input"
                  rows={3}
                  maxLength={2000}
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder={
                    listingType === 'product'
                      ? 'Share details about quality, packaging, accuracy, or delivery...'
                      : 'Share details about punctuality, service quality, communication, or pricing...'
                  }
                  className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B] placeholder-[#5C6355]"
                  required
                />
              </div>

              {submitError && (
                <div className="p-2.5 bg-red-500/10 backdrop-blur-md shadow-[0_6px_18px_-8px_rgba(239,68,68,0.2)] rounded-xl text-xs text-red-700 flex items-start gap-2" role="alert">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="min-h-[40px] px-5 py-2 findora-btn-coral disabled:opacity-60 text-xs font-bold rounded-xl flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSubmitting ? 'Publishing...' : 'Submit Review'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Feedback Status Banner */}
      {submitSuccess && (
        <div className="p-3.5 bg-emerald-500/12 backdrop-blur-md shadow-[0_8px_22px_-10px_rgba(16,185,129,0.22)] rounded-xl text-xs text-emerald-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{submitSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setSubmitSuccess(null)}
            className="text-emerald-800 hover:text-emerald-950 font-semibold cursor-pointer whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {actionError && (
        <div className="p-3.5 bg-red-500/10 backdrop-blur-md shadow-[0_8px_22px_-10px_rgba(239,68,68,0.22)] rounded-xl text-xs text-red-700 flex items-center gap-2" role="alert">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Reviews List States */}
      {isLoading ? (
        <div className="py-10 text-center text-xs text-[#5C6355] space-y-2">
          <Loader2 className="w-6 h-6 animate-spin text-[#F95C4B] mx-auto" />
          <p>Loading customer reviews...</p>
        </div>
      ) : loadError ? (
        <div className="p-5 glass-surface rounded-2xl text-center space-y-3">
          <AlertCircle className="w-6 h-6 text-red-600 mx-auto" />
          <p className="text-xs text-[#31372B] font-medium">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadReviews()}
            className="min-h-[40px] px-4 py-2 findora-btn-coral text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      ) : reviews.length === 0 ? (
        <div className="py-10 px-4 text-center glass-surface rounded-2xl space-y-2">
          <MessageSquare className="w-8 h-8 text-[#5C6355]/50 mx-auto" />
          <h3 className="text-sm font-bold text-[#31372B]">No reviews yet</h3>
          <p className="text-xs text-[#5C6355] max-w-md mx-auto">
            Be the first Findora member to share an honest rating and review for this {listingType}.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {reviews.map((rev) => {
            const isOwner = Boolean(currentUser?.id && rev.userId === currentUser.id);
            const isEditing = editingReviewId === rev.id;
            const isEdited = rev.updatedAt && rev.createdAt && rev.updatedAt !== rev.createdAt;

            return (
              <article key={rev.id} className="p-4 rounded-2xl bg-[#FAF7EE]/40 space-y-2.5">
                {isEditing ? (
                  <div className="p-4 glass-surface rounded-2xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#31372B]">Edit Your Review</span>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setEditRating(star)}
                            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[#E8DEC8]/45 cursor-pointer"
                            aria-label={`Set rating to ${star} stars`}
                          >
                            <Star
                              className={`w-4 h-4 ${
                                star <= editRating ? 'fill-amber-400 text-amber-500' : 'text-[#5C6355]/50'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>

                    <input
                      type="text"
                      maxLength={120}
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder="Headline (optional)"
                      className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B]"
                    />

                    <textarea
                      rows={3}
                      maxLength={2000}
                      value={editComment}
                      onChange={(e) => setEditComment(e.target.value)}
                      className="w-full px-3.5 py-2.5 glass-input text-xs text-[#31372B]"
                    />

                    {editError && (
                      <div className="text-xs text-red-700 font-medium">{editError}</div>
                    )}

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingReviewId(null)}
                        disabled={isSavingEdit}
                        className="min-h-[38px] px-4 py-1.5 glass-btn-secondary text-xs font-semibold text-[#31372B] cursor-pointer whitespace-nowrap"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveEdit(rev.id)}
                        disabled={isSavingEdit}
                        className="min-h-[38px] px-4 py-1.5 findora-btn-coral disabled:opacity-60 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
                      >
                        {isSavingEdit ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-[#31372B]">{rev.reviewerName}</span>
                          {rev.isVerifiedPurchase && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C93B2B]">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>
                                {listingType === 'product' ? 'Verified Purchase' : 'Verified Booking'}
                              </span>
                            </span>
                          )}
                          <span className="text-[#5C6355]/50" aria-hidden="true">·</span>
                          <span className="text-xs text-[#5C6355] font-mono tabular-nums">
                            {formatReviewDate(rev.createdAt)}
                            {isEdited ? ' (edited)' : ''}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <StarRatingRow rating={rev.rating} size="sm" />
                          {rev.title && (
                            <span className="text-xs font-bold text-[#31372B]">{rev.title}</span>
                          )}
                        </div>
                      </div>

                      {isOwner && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditing(rev)}
                            className="min-h-[34px] px-2.5 py-1 glass-btn-secondary text-xs font-semibold text-[#31372B] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            aria-label="Edit your review"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteReview(rev)}
                            disabled={isDeletingId === rev.id}
                            className="min-h-[34px] px-2.5 py-1 glass-btn-secondary hover:bg-red-500/12 text-xs font-semibold text-red-700 flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            aria-label="Delete your review"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <p className="text-xs sm:text-sm text-[#31372B]/90 leading-relaxed whitespace-pre-line">
                      {rev.comment}
                    </p>
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
