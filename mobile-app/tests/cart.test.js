const test = require("node:test");
const assert = require("node:assert/strict");
const {
  CartValidationError, addCartItem, setCartQuantity, removeCartItem, reconcileCart, cartHasInvalidQuantity,
} = require("../src/cart");

const vinyl = { id: 7, name: "Azul", author: "Marta", price: 28, stock: 2 };

test("añade, modifica y quita discos sin admitir cantidades inválidas", () => {
  const one = addCartItem([], vinyl);
  assert.equal(one[0].quantity, 1);
  const two = addCartItem(one, vinyl);
  assert.equal(two[0].quantity, 2);
  assert.throws(() => addCartItem(two, vinyl), CartValidationError);
  assert.throws(() => setCartQuantity(two, vinyl.id, 0), /entre 1 y 99/);
  assert.throws(() => setCartQuantity(two, vinyl.id, 3), /Solo quedan 2/);
  assert.deepEqual(removeCartItem(two, vinyl.id), []);
});

test("detecta cambios de precio y stock y bloquea la confirmación", () => {
  const initial = addCartItem(addCartItem([], vinyl), vinyl);
  const result = reconcileCart(initial, [{ ...vinyl, price: 30, stock: 1 }]);
  assert.equal(result.items[0].unit_price, 30);
  assert.equal(result.items[0].available_stock, 1);
  assert.equal(result.items[0].quantity, 2);
  assert.equal(result.notices.length, 2);
  assert.match(result.notices.join(" "), /precio ha cambiado/);
  assert.match(result.notices.join(" "), /stock disponible ahora es 1/);
  assert.equal(cartHasInvalidQuantity(result.items), true);
});
