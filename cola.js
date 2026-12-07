// Direccion y llave publica para conectarse a Supabase
const SUPABASE_URL = "https://aolukxooyhwpbhrbcutk.supabase.co";
const SUPABASE_KEY = "sb_publishable_JO6-A1BWj13oecBB5BDmvQ_I2D1XnPE";

// Crea la conexion con la base de datos si la libreria cargo bien
const db = window.supabase
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
    : null;

// Evita que la ventana de error salga repetida cada 2 segundos si falla el internet
let errorMostrado = false;

class Nodo {
    constructor(valor) {
        this.valor = valor;
        this.siguiente = null;
        this.anterior = null;
    }
}

class Cola {
    constructor() {
        this.primero = null;
        this.ultimo = null;
        this.tamano = 0;
    }

    // encola al final
    encolar(valor) {
        const nuevoNodo = new Nodo(valor);
        if (this.ultimo === null) {
            this.primero = nuevoNodo;
        } else {
            this.ultimo.siguiente = nuevoNodo;
        }
        this.ultimo = nuevoNodo;
        this.tamano++;
    }
    
    // encola  preferenciales al inicio respetando orden  llegada
    encolarPrimero(valor) {
        const nuevoNodo = new Nodo(valor);

        if (this.primero === null) {
            this.primero = nuevoNodo;
            this.ultimo = nuevoNodo;
        } else {
            let actual = this.primero;

            // si ya hay preferenciales al inicio avanza hasta el ultimo
            if (actual.valor.tipo === "Preferencial") {
                while (
                    actual.siguiente !== null &&
                    actual.siguiente.valor.tipo === "Preferencial"
                ) {
                    actual = actual.siguiente;
                }

                nuevoNodo.siguiente = actual.siguiente;
                actual.siguiente = nuevoNodo;

                if (nuevoNodo.siguiente === null) {
                    this.ultimo = nuevoNodo;
                }
            } else {
                // Si no hay preferenciales, coloca el nuevo al principio
                nuevoNodo.siguiente = this.primero;
                this.primero = nuevoNodo;
            }
        }

        this.tamano++;
    }
    // encola en la mitad 
    encolarMedio(valor) {
        if (this.tamano === 0) {
            this.encolar(valor);
            return;
        }

        const nuevoNodo = new Nodo(valor);
        const mitad = Math.floor(this.tamano / 2);

        if (mitad === 0) {
            this.encolarPrimero(valor);
            return;
        }

        let actual = this.primero;
        for (let i = 0; i < mitad - 1; i++) {
            actual = actual.siguiente;
        }

        nuevoNodo.siguiente = actual.siguiente;
        actual.siguiente = nuevoNodo;

        if (nuevoNodo.siguiente === null) {
            this.ultimo = nuevoNodo;
        }
        this.tamano++;
    }

    descolar() {
        if (this.primero === null) return null;
        const valor = this.primero.valor;
        this.primero = this.primero.siguiente;
        if (this.primero === null) {
            this.ultimo = null;
        }
        this.tamano--;
        return valor;
    }

    // Consulta quien es el siguiente sin sacarlo de la fila
    verPrimero() {
        return this.primero !== null ? this.primero.valor : null;
    }

    // elimina un cliente en una posicion especifica
    quitarEn(indice) {
        if (indice < 0 || indice >= this.tamano || this.primero === null) {
            return null;
        }
        if (indice === 0) {
            return this.descolar();
        }
        let actual = this.primero;
        for (let i = 0; i < indice - 1; i++) {
            actual = actual.siguiente;
        }
        const eliminado = actual.siguiente.valor;
        actual.siguiente = actual.siguiente.siguiente;
        if (actual.siguiente === null) {
            this.ultimo = actual;
        }
        this.tamano--;
        return eliminado;
    }

    imprimir() {
        let actual = this.primero;
        let texto = "";
        while (actual !== null) {
            texto += `[${actual.valor.turno} - ${actual.valor.nombre}] `;
            actual = actual.siguiente;
        }
        console.log(texto === "" ? "Cola vacia" : texto);
    }
}

class ListaDoblementeEnlazada {
    constructor() {
        this.cabeza = null;
        this.cola = null;
        this.tamano = 0;
    }

    ingresarAlInicio(valor) {
        const nuevoNodo = new Nodo(valor);
        if (!this.cabeza) {
            this.cabeza = this.cola = nuevoNodo;
        } else {
            nuevoNodo.siguiente = this.cabeza;
            this.cabeza.anterior = nuevoNodo;
            this.cabeza = nuevoNodo;
        }
        this.tamano++;
    }

    ingresarAlFinal(valor) {
        const nuevoNodo = new Nodo(valor);
        if (!this.cola) {
            this.cabeza = this.cola = nuevoNodo;
        } else {
            nuevoNodo.anterior = this.cola;
            this.cola.siguiente = nuevoNodo;
            this.cola = nuevoNodo;
        }
        this.tamano++;
    }

    ingresarEnPosicion(valor, posicion) {
        if (posicion <= 0) {
            this.ingresarAlInicio(valor);
            return;
        }
        if (posicion >= this.tamano) {
            this.ingresarAlFinal(valor);
            return;
        }
        const nuevoNodo = new Nodo(valor);
        let actual = this.cabeza;
        for (let i = 0; i < posicion - 1 && actual; i++) {
            actual = actual.siguiente;
        }
        if (!actual) {
            this.ingresarAlFinal(valor);
            return;
        }
        nuevoNodo.siguiente = actual.siguiente;
        nuevoNodo.anterior = actual;
        if (actual.siguiente) {
            actual.siguiente.anterior = nuevoNodo;
        }
        actual.siguiente = nuevoNodo;
        if (!nuevoNodo.siguiente) {
            this.cola = nuevoNodo;
        }
        this.tamano++;
    }
}

// --- conexion con supabase ---

// Muestra un aviso si falla el internet o las llaves de Supabase
function errorConexion(error) {
    console.error("Error de Supabase:", error);
    if (!errorMostrado) {
        errorMostrado = true;
        mostrarMensaje(
            "No se pudo conectar con Supabase. Verifica tu URL, API Key o conexion a internet.",
        );
    }
}

// Descarga los clientes que estan en espera y arma la cola en su orden
async function obtenerCola() {
    if (!db) {
        errorConexion("Cliente Supabase no cargado");
        return null;
    }

    // SQL: SELECT * FROM turnos WHERE estado = 'espera' AND archivado = false ORDER BY orden ASC;
    const { data, error } = await db
        .from("turnos")
        .select("*")
        .eq("estado", "espera")
        .eq("archivado", false)
        .order("orden", { ascending: true });

    if (error) {
        errorConexion(error);
        return null;
    }

    // data devuelve un array
    const cola = new Cola();
    for (let i = 0; i < data.length; i++) {
        cola.encolar(data[i]);
    }
    return cola;
}

// Recorre la cola y guarda en Supabase la nueva posicion (por si se atendio a alguien o se cambio el orden)
async function guardarOrdenCola(cola) {
    let actual = cola.primero;
    let i = 0;

    while (actual !== null) {
        // SQL: UPDATE turnos SET orden = i WHERE id = actual.valor.id;
        await db.from("turnos").update({ orden: i }).eq("id", actual.valor.id);
        actual = actual.siguiente;
        i++;
    }
}

// Trae de Supabase las cajas, los turnos del dia y los anuncios de la pantalla
async function obtenerEstado() {
    if (!db) {
        errorConexion("Cliente Supabase no cargado");
        return null;
    }

    // Consulta las cajas junto con los datos del cliente que atienden
    // SQL: SELECT cajas.*, turnos.* FROM cajas LEFT JOIN turnos ON cajas.turno_id = turnos.id ORDER BY cajas.id ASC;
    const resCajas = await db
        .from("cajas")
        .select("*, cliente:turnos(*)")
        .order("id", { ascending: true });

    // Consulta todos los turnos de hoy que no han sido reiniciados
    // SQL: SELECT * FROM turnos WHERE archivado = false ORDER BY id ASC;
    const resTurnos = await db
        .from("turnos")
        .select("*")
        .eq("archivado", false)
        .order("id", { ascending: true });

    // Consulta las tasas de cambio, publicidad y el ultimo turno llamado
    // SQL: SELECT * FROM configuracion WHERE id = 1 LIMIT 1;
    const resConfig = await db
        .from("configuracion")
        .select("*")
        .eq("id", 1)
        .single();

    // Maneja errores de conexion
    if (resCajas.error || resTurnos.error || resConfig.error) {
        errorConexion(resCajas.error || resTurnos.error || resConfig.error);
        return null;
    }

    const historialAtendidos = new ListaDoblementeEnlazada();

    // Cuenta cuantos turnos hay de cada tipo y guarda los atendidos ordenados por hora de atencion
    let normal = 0;
    let vip = 0;
    let preferencial = 0;

    // turnos del dia
    for (let i = 0; i < resTurnos.data.length; i++) {
        const t = resTurnos.data[i];

        // contadores de turnos por tipo
        if (t.tipo === "Normal") normal++;
        else if (t.tipo === "VIP") vip++;
        else if (t.tipo === "Preferencial") preferencial++;

        // obtiene los datos de los turnos atendidos
        if (t.estado === "atendido") {
            const registro = {
                turno: t.turno,
                nombre: t.nombre,
                dni: t.dni,
                tramite: t.tramite,
                tipo: t.tipo,
                caja: t.caja_nombre,
                horaAtencion: t.hora_atencion || t.hora,
            };

            // Recorre la lista para encontrar en que posicion va segun la hora de atencion
            let actual = historialAtendidos.cabeza;
            let posicion = 0;
            while (
                actual !== null &&
                actual.valor.horaAtencion <= registro.horaAtencion
            ) {
                actual = actual.siguiente;
                posicion++;
            }

            // guarda en la siguiente posicion
            historialAtendidos.ingresarEnPosicion(registro, posicion);
        }
    }

    // Devuelve toda la informacion ordenada para usarla en las demas pantallas
    const cfg = resConfig.data;
    return {
        // estadisticas de turnos
        normal: normal,
        vip: vip,
        preferencial: preferencial,
        atendidos: historialAtendidos.tamano,
        historialAtendidos: historialAtendidos,
        // cajas y ultimo turno llamado
        cajas: resCajas.data,
        ultimoLlamado: cfg.ultimo_turno
            ? {
                  turno: cfg.ultimo_turno,
                  nombre: cfg.ultimo_nombre,
                  caja: cfg.ultimo_caja,
              }
            : null,
        // tasas de cambio y publicidad
        anuncios: {
            compra: cfg.compra_usd,
            venta: cfg.venta_usd,
            compraEuro: cfg.compra_eur,
            ventaEuro: cfg.venta_eur,
            publicidad: cfg.publicidad,
        },
    };
}

function mostrarMensaje(mensaje) {
    const texto = document.getElementById("textoModal");
    if (texto) {
        texto.innerHTML = mensaje;
        const modal = bootstrap.Modal.getOrCreateInstance(
            document.getElementById("modalMensaje"),
        );
        modal.show();
    } else {
        alert(mensaje);
    }
}
