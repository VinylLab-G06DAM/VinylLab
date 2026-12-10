<<<<<<< HEAD
"use strict";
const electron = require("electron");
const desktopApi = {
  session: {
    get: () => electron.ipcRenderer.invoke("session:get"),
    login: (credentials) => electron.ipcRenderer.invoke("session:login", credentials),
    logout: () => electron.ipcRenderer.invoke("session:logout"),
    onEnded: (listener) => {
      const handler = (_event, reason) => listener(reason);
      electron.ipcRenderer.on("session:ended", handler);
      return () => electron.ipcRenderer.removeListener("session:ended", handler);
    }
  },
  clients: {
    list: () => electron.ipcRenderer.invoke("clients:list"),
    get: (clientId) => electron.ipcRenderer.invoke("clients:get", clientId),
    create: (input) => electron.ipcRenderer.invoke("clients:create", input),
    update: (clientId, input) => electron.ipcRenderer.invoke("clients:update", clientId, input),
    remove: (clientId) => electron.ipcRenderer.invoke("clients:remove", clientId)
  },
  vinyls: {
    list: () => electron.ipcRenderer.invoke("vinyls:list"),
    get: (vinylId) => electron.ipcRenderer.invoke("vinyls:get", vinylId),
    create: (input) => electron.ipcRenderer.invoke("vinyls:create", input),
    update: (vinylId, input) => electron.ipcRenderer.invoke("vinyls:update", vinylId, input),
    remove: (vinylId) => electron.ipcRenderer.invoke("vinyls:remove", vinylId)
  },
  services: {
    list: () => electron.ipcRenderer.invoke("services:list"),
    get: (serviceId) => electron.ipcRenderer.invoke("services:get", serviceId),
    create: (input) => electron.ipcRenderer.invoke("services:create", input),
    update: (serviceId, input) => electron.ipcRenderer.invoke("services:update", serviceId, input),
    deactivate: (serviceId) => electron.ipcRenderer.invoke("services:deactivate", serviceId),
    remove: (serviceId) => electron.ipcRenderer.invoke("services:remove", serviceId)
  },
  reservations: {
    list: (filters) => electron.ipcRenderer.invoke("reservations:list", filters),
    get: (reservationId) => electron.ipcRenderer.invoke("reservations:get", reservationId),
    create: (input) => electron.ipcRenderer.invoke("reservations:create", input),
    update: (reservationId, input) => electron.ipcRenderer.invoke("reservations:update", reservationId, input),
    remove: (reservationId) => electron.ipcRenderer.invoke("reservations:remove", reservationId)
  },
  orders: {
    list: () => electron.ipcRenderer.invoke("orders:list"),
    get: (orderId) => electron.ipcRenderer.invoke("orders:get", orderId),
    updateFulfillment: (orderId, status) => electron.ipcRenderer.invoke("orders:fulfillment", orderId, status),
    updatePayment: (orderId, status) => electron.ipcRenderer.invoke("orders:payment", orderId, status)
  }
};
electron.contextBridge.exposeInMainWorld("desktopApi", desktopApi);
=======
let electron = require("electron");
// electron/preload.ts
electron.contextBridge.exposeInMainWorld("desktopApi", {
	session: {
		get: () => electron.ipcRenderer.invoke("session:get"),
		login: (credentials) => electron.ipcRenderer.invoke("session:login", credentials),
		logout: () => electron.ipcRenderer.invoke("session:logout"),
		onEnded: (listener) => {
			const handler = (_event, reason) => listener(reason);
			electron.ipcRenderer.on("session:ended", handler);
			return () => electron.ipcRenderer.removeListener("session:ended", handler);
		}
	},
	clients: {
		list: () => electron.ipcRenderer.invoke("clients:list"),
		get: (clientId) => electron.ipcRenderer.invoke("clients:get", clientId),
		create: (input) => electron.ipcRenderer.invoke("clients:create", input),
		update: (clientId, input) => electron.ipcRenderer.invoke("clients:update", clientId, input),
		remove: (clientId) => electron.ipcRenderer.invoke("clients:remove", clientId)
	},
	vinyls: {
		list: () => electron.ipcRenderer.invoke("vinyls:list"),
		get: (vinylId) => electron.ipcRenderer.invoke("vinyls:get", vinylId),
		create: (input) => electron.ipcRenderer.invoke("vinyls:create", input),
		update: (vinylId, input) => electron.ipcRenderer.invoke("vinyls:update", vinylId, input),
		remove: (vinylId) => electron.ipcRenderer.invoke("vinyls:remove", vinylId)
	},
	services: {
		list: () => electron.ipcRenderer.invoke("services:list"),
		get: (serviceId) => electron.ipcRenderer.invoke("services:get", serviceId),
		create: (input) => electron.ipcRenderer.invoke("services:create", input),
		update: (serviceId, input) => electron.ipcRenderer.invoke("services:update", serviceId, input),
		deactivate: (serviceId) => electron.ipcRenderer.invoke("services:deactivate", serviceId),
		remove: (serviceId) => electron.ipcRenderer.invoke("services:remove", serviceId)
	},
	reservations: {
		list: (filters) => electron.ipcRenderer.invoke("reservations:list", filters),
		get: (reservationId) => electron.ipcRenderer.invoke("reservations:get", reservationId),
		create: (input) => electron.ipcRenderer.invoke("reservations:create", input),
		update: (reservationId, input) => electron.ipcRenderer.invoke("reservations:update", reservationId, input),
		remove: (reservationId) => electron.ipcRenderer.invoke("reservations:remove", reservationId)
	},
	orders: {
		list: () => electron.ipcRenderer.invoke("orders:list"),
		get: (orderId) => electron.ipcRenderer.invoke("orders:get", orderId),
		updateFulfillment: (orderId, status) => electron.ipcRenderer.invoke("orders:fulfillment", orderId, status),
		updatePayment: (orderId, status) => electron.ipcRenderer.invoke("orders:payment", orderId, status)
	}
});
>>>>>>> c55b0d13fc9f8e3dfb8c9d8355b853935244740c
