import React, { useState, useRef, useEffect, useId } from 'react';
import { 
  Search, 
  ChevronDown, 
  Check, 
  User, 
  Store, 
  Truck, 
  Wrench, 
  Compass, 
  HeartHandshake, 
  Pill, 
  Utensils, 
  Hammer, 
  DraftingCompass, 
  HardHat, 
  Sparkles, 
  Scissors, 
  Briefcase,
  GraduationCap,
  BookOpen,
  Building2,
  UserCheck,
  Plus,
  Laptop,
  Users,
  Car
} from 'lucide-react';
import { ACCOUNT_TYPE_OPTIONS, AccountTypeOption, buildAccountTypeOptions } from '../data/accountTypes';
import { useApp } from '../context/AppContext';
import { TaxonomyCategory } from '../types';

interface AccountTypeSelectProps {
  value: string;
  onChange: (option: AccountTypeOption) => void;
  disabled?: boolean;
  onSuggestCategory?: () => void;
  customCategories?: TaxonomyCategory[];
}

const getCategoryIcon = (id: string) => {
  if (id.startsWith('store')) return Store;
  switch (id) {
    case 'customer': return User;
    case 'tutor':
    case 'tutor_maths':
    case 'tutor_science':
    case 'tutor_languages':
    case 'job_education':
      return GraduationCap;
    case 'institute':
    case 'tuition_academy':
      return BookOpen;
    case 'employer':
      return Building2;
    case 'job_tech':
    case 'tech_coding':
      return Laptop;
    case 'job_retail':
      return Store;
    case 'job_trades':
      return Hammer;
    case 'job_hospitality':
      return Utensils;
    case 'job_seeker': return UserCheck;
    case 'driver': return Car;
    case 'delivery': return Truck;
    case 'mechanic': return Wrench;
    case 'guide': return Compass;
    case 'ayurvedic': return HeartHandshake;
    case 'pharmacy': return Pill;
    case 'hospitality': return Utensils;
    case 'carpenter': return Hammer;
    case 'architect': return DraftingCompass;
    case 'engineer': return HardHat;
    case 'labour': return Users;
    case 'beauty_parlour': return Sparkles;
    case 'salon': return Scissors;
    default: return Briefcase;
  }
};

export const AccountTypeSelect: React.FC<AccountTypeSelectProps> = ({
  value,
  onChange,
  disabled = false,
  onSuggestCategory,
  customCategories
}) => {
  const { taxonomyCategories } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  // Unified dynamic options computed directly from the shared database taxonomy
  const activeCategories = customCategories && customCategories.length > 0 ? customCategories : taxonomyCategories;
  const options = React.useMemo(() => {
    return buildAccountTypeOptions(activeCategories);
  }, [activeCategories]);

  const selectedOption =
    options.find(o => o.id === value) ||
    options.find(o => !value.startsWith('store_') && o.providerType === value) ||
    options[0];

  const filteredOptions = options.filter(option => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      option.label.toLowerCase().includes(q) ||
      option.group.toLowerCase().includes(q) ||
      option.description.toLowerCase().includes(q)
    );
  });

  // Handle outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  // Reset highlight on query change
  useEffect(() => {
    setHighlightedIndex(0);
  }, [searchQuery]);

  // Focus search input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    } else {
      setSearchQuery('');
    }
  }, [isOpen]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;

    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev + 1) % Math.max(1, filteredOptions.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev - 1 + filteredOptions.length) % Math.max(1, filteredOptions.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredOptions[highlightedIndex]) {
        onChange(filteredOptions[highlightedIndex]);
        setIsOpen(false);
      }
    }
  };

  const SelectedIcon = getCategoryIcon(selectedOption.id);

  return (
    <div className="relative w-full space-y-2" ref={containerRef}>
      <div className="flex items-center justify-between gap-2">
        <label 
          htmlFor={`${listboxId}-trigger`} 
          className="block text-[13px] font-semibold text-[#31372B]"
        >
          Account Type <span className="text-[#C93B2B]">*</span>
        </label>
        <span className="text-xs text-[#5C6355]">
          {selectedOption.group}
        </span>
      </div>

      {/* Trigger Button */}
      <button
        id={`${listboxId}-trigger`}
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        onKeyDown={handleKeyDown}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        className={`w-full min-h-[56px] p-3 sm:px-4 sm:py-3.5 glass-input rounded-xl transition-all text-left flex items-center justify-between gap-3 cursor-pointer shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B]/30 ${
          isOpen 
            ? 'shadow-[0_12px_28px_-10px_rgba(249,92,75,0.32)] bg-[#FAF7EE]/85' 
            : 'hover:bg-[#FAF7EE]/75'
        } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-xl bg-[#E8DEC8]/55 text-[#C93B2B] flex items-center justify-center shrink-0">
            <SelectedIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-bold text-[#31372B] truncate">
                {selectedOption.label}
              </span>
            </div>
            <p className="text-xs text-[#5C6355] truncate mt-0.5">
              {selectedOption.description}
            </p>
          </div>
        </div>

        <ChevronDown className={`w-4 h-4 text-[#5C6355] shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div 
          id={listboxId}
          role="listbox"
          aria-label="Select Account Type"
          className="absolute z-50 left-0 right-0 top-full mt-1.5 findora-glass-elevated rounded-2xl max-h-[380px] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-100"
        >
          {/* Search Header */}
          <div className="px-3.5 py-2.5 bg-[#FAF7EE]/80 backdrop-blur-md sticky top-0 z-10 flex items-center gap-2.5 min-h-[44px]">
            <Search className="w-4 h-4 text-[#5C6355] shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search account type (e.g., driver, salon, tour, food, pharmacy)..."
              className="w-full text-sm bg-transparent outline-none text-[#31372B] placeholder-[#5C6355] focus:ring-0"
              aria-label="Filter account types"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs font-medium text-[#5C6355] hover:text-[#31372B] px-2 py-1 cursor-pointer shrink-0"
              >
                Clear
              </button>
            )}
          </div>

          {/* Options List */}
          <div className="overflow-y-auto space-y-1 flex-1 p-1.5">
            {filteredOptions.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#5C6355]">
                No matching account type found for &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              filteredOptions.map((option, index) => {
                const isSelected = option.id === selectedOption.id;
                const isHighlighted = index === highlightedIndex;
                const OptionIcon = getCategoryIcon(option.id);

                return (
                  <div
                    key={option.id}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(option);
                      setIsOpen(false);
                    }}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    className={`p-3 rounded-xl flex items-start gap-3 transition-colors cursor-pointer min-h-[44px] ${
                      isSelected
                        ? 'bg-[#31372B] text-[#FAF7EE]'
                        : isHighlighted
                        ? 'bg-[#E8DEC8]/50 text-[#31372B]'
                        : 'hover:bg-[#E8DEC8]/35 text-[#31372B]'
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                      isSelected ? 'bg-[#FAF7EE]/15 text-[#FAF7EE]' : 'bg-[#E8DEC8]/60 text-[#C93B2B]'
                    }`}>
                      <OptionIcon className="w-4 h-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                          <span className={`text-sm font-bold ${isSelected ? 'text-[#FAF7EE]' : 'text-[#31372B]'}`}>
                            {option.label}
                          </span>
                          <span className={`text-xs font-medium ${
                            isSelected ? 'text-[#FAF7EE]/80' : 'text-[#5C6355]'
                          }`}>
                            · {option.group}
                          </span>
                        </div>

                        {isSelected && (
                          <Check className="w-4 h-4 text-[#F95C4B] shrink-0" />
                        )}
                      </div>

                      <p className={`text-xs leading-relaxed mt-1 line-clamp-2 ${
                        isSelected ? 'text-[#FAF7EE]/85' : 'text-[#5C6355]'
                      }`}>
                        {option.description}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Suggest Missing Category Footer */}
          {onSuggestCategory && (
            <div className="px-3.5 py-2.5 bg-[#FAF7EE]/75 backdrop-blur-md flex items-center justify-between gap-2 min-h-[44px]">
              <span className="text-xs text-[#5C6355]">Don&apos;t see your profession?</span>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onSuggestCategory();
                }}
                className="text-xs font-semibold text-[#C93B2B] hover:text-[#F95C4B] hover:underline flex items-center gap-1 cursor-pointer py-1 px-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Suggest Category</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
