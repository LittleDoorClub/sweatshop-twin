export const products={
  // 19 Dec 2026: names, variants and pictures from Gabe's real listings (Cozy/gabe-products/ORDER-PICTURES.md).
  // Both framed orders are the same product, so they show the same picture; only the real variant differs.
  // `photo` is the store's own picture; if it can't load, the local picture is shown instead.
  graboid:{name:'Graboid Wall Art',finish:'Keepsake only',sku:'CAF-TREMORS-GRABOID-WALL-ART',image:'assembled-photo',art:true,kit:true,
    photo:'https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.7161997113_1yq3.jpg?v=1794873416'},
  bronze:{name:'Graboid Wall Art',finish:'Keepsake + Magnet',sku:'CAF-TREMORS-GRABOID-WALL-ART',image:'assembled-photo',art:true,kit:true,
    photo:'https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.7161997113_1yq3.jpg?v=1794873416'},
  magnet:{name:'Tremors Fridge Magnet',finish:'Single magnet',image:'order-magnet',
    photo:'https://cdn.shopify.com/s/files/1/0793/0898/0466/files/shopify-2.jpg?v=1796604222'}
};
export const orders=[
  {id:'S102',channel:'Shopify',stage:'packing',lines:[{sku:'graboid',quantity:2}]},
  {id:'S104',channel:'Shopify',stage:'assembly',lines:[{sku:'bronze',quantity:1}]},
  {id:'E101',channel:'Etsy',stage:'packing',lines:[{sku:'magnet',quantity:2}]}
];
export const storeKey='sweatshop-mobile-orders-v4';

export function statusFor({packed, quantity, stage, assembled, packingStarted}) {
  if (packed === quantity) return 'Packed';
  if (packed > 0) return packed + ' / ' + quantity + ' packed';
  if (packingStarted) return 'Packing';
  if (stage === 'assembly' && !assembled) return 'Assembly due';
  return 'Ready to pack';
}

// The display reads the operator's existing sample fixture without editing it.
export function sampleTickets(saved) {
  return orders.map(order => {
    const quantity = order.lines.reduce((total, line) => total + line.quantity, 0);
    const job = saved?.[order.id];
    const packed = Number.isInteger(job?.packed) && job.packed >= 0 && job.packed <= quantity
      ? job.packed : 0;
    return {
      id:order.id,
      title:products[order.lines[0].sku].name,
      quantity,
      status:statusFor({
        packed, quantity, stage:order.stage, assembled:job?.assembled === true,
        packingStarted:Array.isArray(job?.units) && job.units.some(unit =>
          Array.isArray(unit?.checked) && unit.checked.length > 0)
      })
    };
  });
}
