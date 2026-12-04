import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { 
  Package, 
  Check, 
  Download,
  Coins,
  ShieldCheck,
  FileText,
  CheckCircle2,
  Truck,
  Store as StoreIcon,
  AlertTriangle,
  RefreshCw,
  Loader2
} from 'lucide-react';
import { OrderStatus } from '../types';
import { PriceDisplay } from './PriceDisplay';

export const OrderTrackingView: React.FC = () => {
  const { 
    orders,
    isOrdersLoading,
    ordersError,
    loadOrders,
    stores,
    activeOrder, 
    setActiveOrderId, 
    formatPrice, 
    globalCurrency,
    setIsCurrencyModalOpen,
    currentRole, 
    updateOrderStatus 
  } = useApp();

  const [receiptDownloaded, setReceiptDownloaded] = useState(false);
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const activeStore = activeOrder ? stores.find(s => s.id === activeOrder.storeId) : undefined;

  if (ordersError && !activeOrder) {
    return (
      <div className="findora-glass-elevated rounded-3xl shadow-[0_14px_36px_-12px_rgba(239,68,68,0.22)] p-8 text-center max-w-xl mx-auto space-y-3 text-[#31372B]">
        <AlertTriangle className="w-10 h-10 text-red-600 mx-auto" />
        <h2 className="font-editorial text-lg font-bold text-[#31372B]">Unable to Load Orders</h2>
        <p className="text-xs text-red-700 leading-relaxed">{ordersError}</p>
        <button
          type="button"
          onClick={() => void loadOrders()}
          className="findora-btn-coral inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Loading Orders</span>
        </button>
      </div>
    );
  }

  if (isOrdersLoading && !activeOrder) {
    return (
      <div className="findora-glass-elevated rounded-3xl p-12 text-center max-w-xl mx-auto space-y-3 text-[#31372B]">
        <Loader2 className="w-8 h-8 text-[#F95C4B] mx-auto animate-spin" />
        <h2 className="font-editorial text-lg font-bold text-[#31372B]">Loading Your Orders...</h2>
      </div>
    );
  }

  if (!activeOrder) {
    if (orders.length > 0) {
      return (
        <div className="findora-glass-elevated rounded-3xl p-6 max-w-2xl mx-auto space-y-4 text-[#31372B]">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-lg font-bold text-[#31372B]">Select an Order to Track</h2>
            <button
              type="button"
              onClick={() => void loadOrders()}
              className="text-xs font-semibold text-[#C93B2B] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>
          <div className="space-y-2">
            {orders.map(order => (
              <button
                key={order.id}
                type="button"
                onClick={() => setActiveOrderId(order.id)}
                className="w-full text-left p-4 glass-card glass-card-hover rounded-2xl flex items-center justify-between gap-4 cursor-pointer"
              >
                <div>
                  <div className="font-mono text-xs font-bold text-[#31372B]">ORDER #{order.id}</div>
                  <div className="text-xs text-[#5C6355] mt-0.5">{order.storeName} · {order.placedAt}</div>
                </div>
                <span className="text-xs font-semibold capitalize px-2.5 py-1 glass-surface rounded-lg">
                  {order.status.replace(/_/g, ' ')}
                </span>
              </button>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="findora-glass-elevated rounded-3xl p-12 text-center max-w-xl mx-auto space-y-3 text-[#31372B]">
        <Package className="w-10 h-10 text-[#5C6355] mx-auto" />
        <h2 className="font-editorial text-lg font-bold text-[#31372B]">No Active Orders</h2>
        <p className="text-xs text-[#5C6355]">
          When you place an order, status and delivery updates will appear here.
        </p>
      </div>
    );
  }

  const steps: { key: OrderStatus; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'placed', label: 'Placed', icon: FileText },
    { key: 'confirmed', label: 'Confirmed', icon: CheckCircle2 },
    { key: 'preparing', label: 'Preparing', icon: Package },
    { 
      key: activeOrder.fulfilmentType === 'delivery' ? 'dispatched' : 'ready_for_pickup', 
      label: activeOrder.fulfilmentType === 'delivery' ? 'Dispatched' : 'Ready for Pickup',
      icon: activeOrder.fulfilmentType === 'delivery' ? Truck : StoreIcon
    },
    { key: 'completed', label: 'Completed', icon: Check }
  ];

  const currentStepIndex = steps.findIndex(s => s.key === activeOrder.status);

  const handleDownloadReceipt = () => {
    setReceiptDownloaded(true);
    const receiptData = {
      orderId: activeOrder.id,
      store: activeOrder.storeName,
      customer: activeOrder.customerName,
      placedAt: activeOrder.placedAt,
      items: activeOrder.items,
      totalAmount: activeOrder.totalAmount,
      currency: activeOrder.currency,
      paymentStatus: activeOrder.paymentStatus,
      statusHistory: activeOrder.statusHistory
    };
    const blob = new Blob([JSON.stringify(receiptData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `receipt_${activeOrder.id}.json`;
    a.click();
    setTimeout(() => setReceiptDownloaded(false), 2000);
  };

  return (
    <div className="max-w-5xl xl:max-w-6xl mx-auto space-y-4 sm:space-y-5 text-[#31372B]">
      {/* Header & Order Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 findora-glass rounded-3xl">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-base font-bold text-[#31372B]">
              ORDER #{activeOrder.id}
            </span>
            <span className="text-[#31372B]/25">·</span>
            <span className="text-xs font-semibold text-emerald-700">
              Payment Confirmed
            </span>
          </div>
          <p className="text-xs text-[#5C6355] mt-1">
            Placed on {activeOrder.placedAt} · Fulfilled by <strong className="text-[#31372B]">{activeOrder.storeName}</strong>
          </p>
        </div>

        {orders.length > 1 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#5C6355]">Other orders:</span>
            <select
              value={activeOrder.id}
              onChange={(e) => setActiveOrderId(e.target.value)}
              className="glass-input px-3 py-1.5 font-mono text-xs text-[#31372B] cursor-pointer"
            >
              {orders.map(o => (
                <option key={o.id} value={o.id}>
                  #{o.id} ({o.storeName})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Visual Fulfilment Status Stepper */}
      <div className="findora-glass rounded-3xl p-6 sm:p-8 space-y-6">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#5C6355] font-mono mb-6">
            Fulfilment Progress
          </h2>

          <div className="relative">
            <div className="absolute top-4 left-4 right-4 h-0.5 bg-[#31372B]/12 -z-0" />

            <div className="grid grid-cols-5 gap-2 relative z-10">
              {steps.map((step, idx) => {
                const isPassed = idx < currentStepIndex;
                const isCurrent = idx === currentStepIndex;

                const StepIcon = step.icon;

                return (
                  <div key={step.key} className="flex flex-col items-center text-center">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                      isPassed
                        ? 'bg-[#31372B] text-[#FAF7EE] shadow-xs'
                        : isCurrent
                          ? 'bg-[#F95C4B] text-[#FAF7EE] shadow-[0_0_0_5px_rgba(249,92,75,0.22),0_6px_16px_-4px_rgba(249,92,75,0.4)]'
                          : 'glass-surface text-[#5C6355]'
                    }`}>
                      {isPassed ? <Check className="w-3.5 h-3.5" /> : <StepIcon className="w-3.5 h-3.5" />}
                    </div>

                    <span className={`text-xs mt-2 font-medium ${
                      isCurrent ? 'text-[#C93B2B] font-bold' : isPassed ? 'text-[#31372B]' : 'text-[#5C6355]'
                    }`}>
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Timestamped Audit History Log */}
        <div className="p-4 glass-surface rounded-2xl space-y-2.5 text-xs">
          <span className="font-bold text-[#31372B] block">Status History</span>
          <div className="space-y-2">
            {activeOrder.statusHistory.map((hist, idx) => (
              <div key={idx} className="p-2.5 rounded-xl bg-[#FAF7EE]/40 flex items-start justify-between text-[#5C6355]">
                <div className="space-y-0.5">
                  <span className="font-semibold text-[#31372B] capitalize">
                    {hist.status.replace('_', ' ')}
                  </span>
                  {hist.note && <p className="text-[#5C6355] text-[11px]">{hist.note}</p>}
                </div>
                <div className="text-right text-[11px] font-mono text-[#5C6355] shrink-0 tabular-nums">
                  <div>{hist.timestamp}</div>
                  <div className="text-[10px] text-[#5C6355]/80">{hist.actor}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {currentRole === 'admin' && (
          <div className="p-4 glass-surface rounded-2xl text-xs space-y-2">
            <span className="font-bold text-[#31372B]">Store Admin Controls</span>
            <p className="text-[#5C6355]">Update order fulfilment status:</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                onClick={() => updateOrderStatus(activeOrder.id, 'confirmed', 'Store acknowledged order')}
                className="glass-btn-secondary px-3 py-1.5 font-medium cursor-pointer"
              >
                Mark Confirmed
              </button>
              <button
                onClick={() => updateOrderStatus(activeOrder.id, 'preparing', 'Staged in packing bay')}
                className="glass-btn-secondary px-3 py-1.5 font-medium cursor-pointer"
              >
                Mark Preparing
              </button>
              <button
                onClick={() => updateOrderStatus(activeOrder.id, activeOrder.fulfilmentType === 'delivery' ? 'dispatched' : 'ready_for_pickup', 'Handed to courier')}
                className="glass-btn-secondary px-3 py-1.5 font-medium cursor-pointer"
              >
                Mark Dispatched / Ready
              </button>
              <button
                onClick={() => updateOrderStatus(activeOrder.id, 'completed', 'Order fulfilled & delivered')}
                className="findora-btn-coral px-3.5 py-1.5 font-semibold rounded-xl cursor-pointer"
              >
                Mark Completed
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Details Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        <div className="findora-glass rounded-3xl p-6 space-y-4 text-xs">
          <h3 className="font-bold uppercase tracking-wider text-[#5C6355] font-mono text-xs pb-1">
            Fulfilment Details
          </h3>

          <div className="space-y-3">
            <div>
              <span className="text-[#5C6355] block">Method</span>
              <span className="font-semibold text-[#31372B] capitalize">
                {activeOrder.fulfilmentType === 'delivery' ? 'Courier Delivery' : 'In-Store Pickup'}
              </span>
            </div>

            <div>
              <span className="text-[#5C6355] block">Store</span>
              <span className="font-semibold text-[#31372B]">{activeOrder.storeName}</span>
            </div>

            <div>
              <span className="text-[#5C6355] block">
                {activeOrder.fulfilmentType === 'delivery' ? 'Delivery Address' : 'Pickup Location'}
              </span>
              <p className="font-medium text-[#31372B] mt-0.5">
                {activeOrder.deliveryAddress.street}, {activeOrder.deliveryAddress.city} {activeOrder.deliveryAddress.postalCode}
              </p>
              {activeOrder.deliveryAddress.instructions && (
                <p className="text-[#5C6355] text-[11px] mt-1">
                  Note: {activeOrder.deliveryAddress.instructions}
                </p>
              )}
            </div>

            <div>
              <span className="text-[#5C6355] block">Estimated Window</span>
              <span className="font-semibold text-[#31372B]">{activeOrder.estimatedWindow}</span>
            </div>
          </div>
        </div>

        {/* Itemized Receipt */}
        <div className="findora-glass rounded-3xl p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between pb-1">
            <h3 className="font-bold uppercase tracking-wider text-[#5C6355] font-mono text-xs">
              Itemized Receipt
            </h3>
            <button
              type="button"
              onClick={() => setIsCurrencyModalOpen(true)}
              className="text-[11px] font-mono text-[#5C6355] hover:text-[#31372B] flex items-center gap-1 cursor-pointer transition-colors"
              title="Change Currency Settings"
            >
              <Coins className="w-3 h-3 text-[#F95C4B]" />
              <span>{globalCurrency.displayCurrency}</span>
            </button>
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto">
            {activeOrder.items.map((item, idx) => (
              <div key={idx} className="p-2.5 rounded-xl bg-[#FAF7EE]/40 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <span className="font-semibold text-[#31372B] block truncate">{item.title}</span>
                  <span className="text-[#5C6355] text-[11px] font-mono tabular-nums">Qty: {item.quantity}</span>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <PriceDisplay
                    amount={item.totalPrice}
                    currency={item.currency}
                    size="xs"
                    layout="stacked"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 space-y-1.5 text-xs text-[#5C6355] tabular-nums">
            <div className="flex justify-between items-center">
              <span>Subtotal</span>
              <PriceDisplay amount={activeOrder.itemSubtotal} currency={activeOrder.currency} size="xs" layout="inline" />
            </div>
            <div className="flex justify-between items-center">
              <span>Delivery Fee</span>
              {activeOrder.deliveryFee === 0 ? (
                <span className="font-mono text-emerald-700 font-semibold">Free</span>
              ) : (
                <PriceDisplay amount={activeOrder.deliveryFee} currency={activeOrder.currency} size="xs" layout="inline" />
              )}
            </div>
            <div className="flex justify-between items-center">
              <span>Service Fee</span>
              <PriceDisplay amount={activeOrder.serviceFee} currency={activeOrder.currency} size="xs" layout="inline" />
            </div>
            <div className="mt-2 p-3 rounded-2xl bg-[#FAF7EE]/55">
              <div className="text-xs font-semibold text-[#5C6355] mb-1">Total</div>
              <PriceDisplay
                amount={activeOrder.totalAmount}
                currency={activeOrder.currency}
                size="lg"
                layout="detailed"
                storeName={activeOrder.storeName}
              />
            </div>
          </div>

          <div className="pt-2 flex items-center gap-2">
            <button
              onClick={handleDownloadReceipt}
              className="findora-btn-obsidian flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{receiptDownloaded ? 'Receipt Downloaded' : 'Download Receipt'}</span>
            </button>
            <button
              onClick={() => setIssueModalOpen(true)}
              className="glass-btn-secondary py-2.5 px-3.5 text-xs font-semibold cursor-pointer"
            >
              Contact Store
            </button>
          </div>
        </div>
      </div>

      {/* Contact Store Modal */}
      {issueModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E221A]/45 backdrop-blur-sm">
          <div className="findora-glass-elevated rounded-3xl max-w-sm w-full p-6 space-y-4 text-xs text-[#31372B]">
            <h4 className="font-editorial font-bold text-[#31372B] text-base">Contact {activeOrder.storeName}</h4>
            <p className="text-[#5C6355] leading-relaxed">
              For order status inquiries or delivery instructions:
            </p>
            <div className="p-3.5 glass-surface rounded-2xl space-y-1.5">
              <div><strong className="text-[#31372B]">Store Email:</strong> {activeStore?.contactEmail || 'Not provided by store'}</div>
              <div><strong className="text-[#31372B]">Support Line:</strong> {activeStore?.contactPhone || 'Not provided by store'}</div>
              <div><strong className="text-[#31372B]">Order ID:</strong> #{activeOrder.id}</div>
            </div>
            <button
              onClick={() => setIssueModalOpen(false)}
              className="findora-btn-coral w-full py-2.5 rounded-xl font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
