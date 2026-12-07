function iniciarPantalla() {
    actualizarPantallaPublica();
    setInterval(actualizarPantallaPublica, 2000);
}

async function actualizarPantallaPublica() {
    // Trae de Supabase la fila de espera, el estado de las cajas, los anuncios y el ultimo llamado
    const cola = await obtenerCola();
    const estado = await obtenerEstado();
    // Si fallo la conexion con Supabase, detiene la funcion
    if (!cola || !estado) return;

    if (estado.ultimoLlamado) {
        document.getElementById("llamadoTurno").textContent =
            estado.ultimoLlamado.turno;
        document.getElementById("llamadoDetalle").textContent =
            `${estado.ultimoLlamado.nombre} -> Pasar a ${estado.ultimoLlamado.caja}`;
    } else {
        document.getElementById("llamadoTurno").textContent = "---";
        document.getElementById("llamadoDetalle").textContent =
            "Esperando llamado...";
    }

    const cajasPublico = document.getElementById("cajasPublico");
    cajasPublico.innerHTML = "";
    for (let i = 0; i < estado.cajas.length; i++) {
        const caja = estado.cajas[i];
        if (!caja.activa) continue;

        const turnoActual = caja.cliente ? caja.cliente.turno : "Libre";
        const nombreActual = caja.cliente ? caja.cliente.nombre : "Disponible";
        const badgeColor = caja.cliente ? "bg-primary" : "bg-success";

        cajasPublico.innerHTML += `
            <div class="col-md-6 mb-2">
                <div class="card">
                    <div class="card-body d-flex align-items-center gap-3">
                        <i class="fa-solid fa-cash-register fa-2x text-primary"></i>
                        <div>
                            <strong>${caja.nombre}:</strong> <span class="badge ${badgeColor}">${turnoActual}</span>
                            <div class="text-muted small">${nombreActual}</div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    const siguiente = cola.verPrimero();
    if (siguiente) {
        document.getElementById("proximoTurno").textContent = siguiente.turno;
        document.getElementById("proximoNombre").textContent =
            `${siguiente.nombre} (${siguiente.tipo})`;
    } else {
        document.getElementById("proximoTurno").textContent = "Sin espera";
        document.getElementById("proximoNombre").textContent = "";
    }

    const listaEspera = document.getElementById("listaEspera");
    listaEspera.innerHTML = "";

    if (cola.primero === null) {
        listaEspera.innerHTML = `<span class="text-muted small">No hay clientes haciendo fila</span>`;
    } else {
        let actual = cola.primero;
        let i = 0;

        // maximo 15 en pantalla
        while (actual !== null && i < 15) {
            const cliente = actual.valor;
            const estiloCard =
                i === 0 ? "border-success border-2 bg-success-subtle" : "";
            const colorIcono = i === 0 ? "text-success" : "text-primary";
            const badgeEstado =
                i === 0
                    ? `<span class="badge bg-success">Sigue</span>`
                    : `<span class="badge bg-secondary">${cliente.tipo}</span>`;
            const flecha =
                actual.siguiente !== null && i < 14
                    ? `<i class="fa-solid fa-arrow-right text-muted"></i>`
                    : "";

            listaEspera.innerHTML += `
                <div class="card text-center p-2 ${estiloCard}">
                    <div class="mb-1"><i class="fa-solid fa-user-clock fa-2x ${colorIcono}"></i></div>
                    <strong>${cliente.turno}</strong>
                    <small class="text-truncate">${cliente.nombre}</small>
                    <div class="mt-1">${badgeEstado}</div>
                </div>
                ${flecha}
            `;

            actual = actual.siguiente;
            i++;
        }
    }

    document.getElementById("pubCompra").textContent = estado.anuncios.compra;
    document.getElementById("pubVenta").textContent = estado.anuncios.venta;
    document.getElementById("pubCompraEuro").textContent =
        estado.anuncios.compraEuro;
    document.getElementById("pubVentaEuro").textContent =
        estado.anuncios.ventaEuro;
    document.getElementById("pubMensaje").textContent =
        estado.anuncios.publicidad;
}
