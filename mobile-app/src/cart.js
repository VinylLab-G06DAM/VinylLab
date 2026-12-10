class CartValidationError extends Error {}

function itemFromVinyl(vinyl, quantity = 1) {
  return {
    vinyl_id: vinyl.id,
    name: vinyl.name,
    author: vinyl.author,
    unit_price: vinyl.price,
    available_stock: vinyl.stock,
    quantity,
  };
}

function validateQuantity(quantity, stock) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    throw new CartValidationError("La cantidad debe estar entre 1 y 99.");
  }
  if (!Number.isInteger(stock) || stock < quantity) {
    throw new CartValidationError(stock > 0
      ? `Solo quedan ${stock} unidades disponibles.`
      : "Este disco está agotado.");
  }
}

function addCartItem(items, vinyl) {
  const existing = items.find((item) => item.vinyl_id === vinyl.id);
  const quantity = (existing?.quantity || 0) + 1;
  validateQuantity(quantity, vinyl.stock);
  if (!existing) return [...items, itemFromVinyl(vinyl, quantity)];
  return items.map((item) => item.vinyl_id === vinyl.id
    ? { ...itemFromVinyl(vinyl, quantity) }
    : item);
}

function setCartQuantity(items, vinylId, quantity) {
  const current = items.find((item) => item.vinyl_id === vinylId);
  if (!current) throw new CartValidationError("El disco ya no está en la cesta.");
  validateQuantity(quantity, current.available_stock);
  return items.map((item) => item.vinyl_id === vinylId ? { ...item, quantity } : item);
}

function removeCartItem(items, vinylId) {
  return items.filter((item) => item.vinyl_id !== vinylId);
}

function reconcileCart(items, vinyls) {
  const byId = new Map(vinyls.map((vinyl) => [vinyl.id, vinyl]));
  const notices = [];
  const next = items.map((item) => {
    const vinyl = byId.get(item.vinyl_id);
    if (!vinyl) return item;
    if (item.unit_price !== vinyl.price) {
      notices.push(`${item.name}: el precio ha cambiado de ${item.unit_price} € a ${vinyl.price} €.`);
    }
    if (item.available_stock !== vinyl.stock) {
      notices.push(`${item.name}: el stock disponible ahora es ${vinyl.stock}.`);
    }
    return itemFromVinyl(vinyl, item.quantity);
  });
  return { items: next, notices };
}

function cartHasInvalidQuantity(items) {
  return items.some((item) => !Number.isInteger(item.quantity) || item.quantity < 1 ||
    item.quantity > 99 || !Number.isInteger(item.available_stock) || item.quantity > item.available_stock);
}

module.exports = {
  CartValidationError, addCartItem, setCartQuantity, removeCartItem, reconcileCart,
  cartHasInvalidQuantity,
};
