import { useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Image,
  Linking,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  CameraView,
  useCameraPermissions,
  useMicrophonePermissions,
  type CameraMode,
  type CameraType,
} from "expo-camera";
import { File } from "expo-file-system";
import { Asset, requestPermissionsAsync } from "expo-media-library";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { VistaVideo } from "./components/VistaVideo";

type Captura = { uri: string; tipo: "foto" | "video" };
type Operacion = "foto" | "microfono" | "grabando" | "deteniendo" | "guardando";

const DURACION_MAXIMA = 30;

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <PracticaCamara />
    </SafeAreaProvider>
  );
}

function PracticaCamara() {
  const cameraRef = useRef<CameraView | null>(null);
  const [permisoCamara, pedirCamara, consultarCamara] = useCameraPermissions();
  const [, pedirMicrofono, consultarMicrofono] = useMicrophonePermissions();
  const [lente, setLente] = useState<CameraType>("back");
  const [modo, setModo] = useState<CameraMode>("picture");
  const [lista, setLista] = useState(false);
  const [errorCamara, setErrorCamara] = useState(false);
  const [captura, setCaptura] = useState<Captura | null>(null);
  const [operacion, setOperacion] = useState<Operacion | null>(null);
  const operacionRef = useRef<Operacion | null>(null);

  useEffect(() => {
    const suscripcion = AppState.addEventListener("change", (estado) => {
      if (estado === "active") {
        void consultarCamara().catch(() => undefined);
      }
    });
    return () => suscripcion.remove();
  }, [consultarCamara]);

  // La ref bloquea pulsaciones repetidas antes del siguiente render.
  function actualizarOperacion(siguiente: Operacion | null) {
    operacionRef.current = siguiente;
    setOperacion(siguiente);
  }

  async function solicitarCamara() {
    try {
      if (permisoCamara?.canAskAgain === false) {
        await Linking.openSettings();
      } else {
        await pedirCamara();
      }
    } catch {
      Alert.alert("Permiso de cámara", "No se pudo consultar el permiso.");
    }
  }

  function informarPermiso(titulo: string, mensaje: string, canAskAgain: boolean) {
    if (canAskAgain) {
      Alert.alert(titulo, mensaje);
      return;
    }
    Alert.alert(titulo, mensaje, [
      { text: "Cerrar", style: "cancel" },
      {
        text: "Abrir ajustes",
        onPress: () => void Linking.openSettings().catch(() => {
          Alert.alert("Ajustes", "No se pudieron abrir los ajustes.");
        }),
      },
    ]);
  }

  function cambiarLente() {
    if (operacionRef.current) return;
    setLista(false);
    setErrorCamara(false);
    setLente((actual) => (actual === "back" ? "front" : "back"));
  }

  function cambiarModo(siguiente: CameraMode) {
    if (operacionRef.current || modo === siguiente) return;
    setLista(false);
    setErrorCamara(false);
    setModo(siguiente);
  }

  async function tomarFoto() {
    const camara = cameraRef.current;
    if (!camara || !lista || operacionRef.current) return;

    actualizarOperacion("foto");
    try {
      const foto = await camara.takePictureAsync();
      if (!foto?.uri) throw new Error("La foto no tiene una URI.");
      setLista(false);
      setCaptura({ uri: foto.uri, tipo: "foto" });
    } catch {
      Alert.alert("Error de captura", "No se pudo tomar la foto.");
    } finally {
      actualizarOperacion(null);
    }
  }

  async function iniciarVideo() {
    const camara = cameraRef.current;
    if (!camara || !lista || operacionRef.current) return;

    actualizarOperacion("microfono");
    try {
      const actual = await consultarMicrofono();
      const permiso = actual.granted || !actual.canAskAgain ? actual : await pedirMicrofono();
      if (!permiso.granted) {
        informarPermiso(
          "Permiso de micrófono",
          "Autoriza el micrófono para grabar video con sonido.",
          permiso.canAskAgain,
        );
        return;
      }

      if (cameraRef.current !== camara) return;
      actualizarOperacion("grabando");
      const video = await camara.recordAsync({ maxDuration: DURACION_MAXIMA });
      if (!video?.uri) throw new Error("El video no tiene una URI.");
      setLista(false);
      setCaptura({ uri: video.uri, tipo: "video" });
    } catch {
      Alert.alert("Error de grabación", "No se pudo grabar el video.");
    } finally {
      actualizarOperacion(null);
    }
  }

  function detenerVideo() {
    const camara = cameraRef.current;
    if (!camara || operacionRef.current !== "grabando") return;

    actualizarOperacion("deteniendo");
    try {
      camara.stopRecording();
    } catch {
      actualizarOperacion("grabando");
      Alert.alert("Error de grabación", "No se pudo detener el video. Intenta de nuevo.");
    }
  }

  async function guardarCaptura() {
    if (!captura || operacionRef.current) return;

    actualizarOperacion("guardando");
    try {
      // Desde Android 10, MediaStore permite publicar archivos propios directamente.
      if (Platform.OS !== "android" || Number(Platform.Version) < 29) {
        const permiso = await requestPermissionsAsync(true, []);
        if (!permiso.granted) {
          informarPermiso(
            "Permiso de galería",
            "Autoriza guardar en la galería. Puedes volver a intentarlo o descartar la captura.",
            permiso.canAskAgain,
          );
          return;
        }
      }

      await Asset.create(captura.uri);
      setLista(false);
      setCaptura(null);
      Alert.alert("Captura guardada", "Ya puedes encontrarla en Fotos o Galería.");
    } catch {
      Alert.alert("Error al guardar", "La captura sigue disponible para que vuelvas a intentar.");
    } finally {
      actualizarOperacion(null);
    }
  }

  function descartarCaptura() {
    if (!captura || operacionRef.current) return;

    try {
      const archivo = new File(captura.uri);
      if (archivo.exists) archivo.delete();
      setLista(false);
      setCaptura(null);
    } catch {
      Alert.alert("Error al descartar", "No se pudo eliminar el archivo temporal.");
    }
  }

  const grabando = operacion === "grabando";
  const estadoVisor = {
    foto: "Tomando foto…",
    microfono: "Consultando micrófono…",
    grabando: "Grabando · máximo 30 s",
    deteniendo: "Terminando video…",
    guardando: "Guardando…",
  };
  const textoEstado = operacion
    ? estadoVisor[operacion]
    : lista ? "Cámara lista" : "Iniciando cámara…";

  return (
    <SafeAreaView style={styles.pantalla}>
      <View style={styles.cabecera}>
        <Text accessibilityRole="header" style={styles.titulo}>
          {captura ? (captura.tipo === "foto" ? "Revisar foto" : "Revisar video") : "Cámara"}
        </Text>
        {permisoCamara?.granted && !captura && (
          <Accion
            texto={lente === "back" ? "Posterior ↻" : "Frontal ↻"}
            etiqueta={lente === "back" ? "Cambiar a cámara frontal" : "Cambiar a cámara posterior"}
            alPulsar={cambiarLente}
            deshabilitada={operacion !== null || (!lista && !errorCamara)}
          />
        )}
      </View>

      {captura ? (
        <>
          <View style={styles.visor}>
            {captura.tipo === "foto" ? (
              <Image
                accessibilityLabel="Foto capturada"
                resizeMode="contain"
                source={{ uri: captura.uri }}
                style={StyleSheet.absoluteFill}
              />
            ) : (
              <VistaVideo key={captura.uri} uri={captura.uri} />
            )}
          </View>
          <View style={styles.pie}>
            <Text style={styles.estado}>Captura temporal</Text>
            <View style={styles.accionesRevision}>
              <Accion texto="Descartar" alPulsar={descartarCaptura} deshabilitada={!!operacion} />
              <Accion
                texto={operacion ? "Guardando…" : "Guardar en galería"}
                alPulsar={guardarCaptura}
                deshabilitada={!!operacion}
                destacada
              />
            </View>
          </View>
        </>
      ) : !permisoCamara?.granted ? (
        <View style={styles.permiso}>
          <Text style={styles.subtitulo}>
            {permisoCamara ? "Permite el acceso a la cámara" : "Consultando permiso…"}
          </Text>
          {permisoCamara && (
            <>
              <Text style={styles.estado}>El acceso permite encuadrar y capturar fotos y videos.</Text>
              <Accion
                texto={permisoCamara.canAskAgain ? "Permitir cámara" : "Abrir ajustes"}
                alPulsar={solicitarCamara}
                destacada
              />
            </>
          )}
        </View>
      ) : (
        <>
          <View style={styles.visor}>
            {/* CameraX reconfigura la vista. En iOS, onCameraReady se emite al montar. */}
            <CameraView
              key={Platform.OS === "ios" ? `${lente}-${modo}` : "camara"}
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              facing={lente}
              mode={modo}
              onCameraReady={() => { setLista(true); setErrorCamara(false); }}
              onMountError={() => { setLista(false); setErrorCamara(true); }}
            />
            {errorCamara && (
              <View style={[StyleSheet.absoluteFill, styles.avisoVisor]}>
                <Text style={styles.estado}>No se pudo abrir esta cámara. Prueba cambiar de lente.</Text>
              </View>
            )}
          </View>
          <View style={styles.pie}>
            <Text accessibilityLiveRegion="polite" style={[styles.estado, grabando && styles.textoGrabando]}>
              {errorCamara ? "Cámara no disponible" : textoEstado}
            </Text>
            <View style={styles.modos}>
              <Accion
                texto="Foto"
                alPulsar={() => cambiarModo("picture")}
                seleccionada={modo === "picture"}
                deshabilitada={!!operacion || (!lista && !errorCamara)}
              />
              <Accion
                texto="Video"
                alPulsar={() => cambiarModo("video")}
                seleccionada={modo === "video"}
                deshabilitada={!!operacion || (!lista && !errorCamara)}
              />
            </View>
            <Accion
              texto={modo === "picture" ? "Tomar foto" : grabando ? "Detener video" : "Grabar video"}
              alPulsar={modo === "picture" ? tomarFoto : grabando ? detenerVideo : iniciarVideo}
              deshabilitada={!grabando && (!lista || !!operacion)}
              grabando={grabando}
              destacada
            />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

type AccionProps = {
  texto: string;
  alPulsar: () => void;
  etiqueta?: string;
  deshabilitada?: boolean;
  destacada?: boolean;
  seleccionada?: boolean;
  grabando?: boolean;
};

function Accion({
  texto, alPulsar, etiqueta, deshabilitada, destacada, seleccionada, grabando,
}: AccionProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta ?? texto}
      accessibilityState={{ disabled: deshabilitada, selected: seleccionada }}
      disabled={deshabilitada}
      onPress={alPulsar}
      style={({ pressed }) => [
        styles.boton,
        destacada && styles.botonDestacado,
        seleccionada && styles.botonSeleccionado,
        grabando && styles.botonDetener,
        (pressed || deshabilitada) && styles.botonAtenuado,
      ]}
    >
      <Text style={[styles.textoBoton, destacada && styles.textoDestacado]}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: "#111615" },
  cabecera: {
    minHeight: 72, paddingHorizontal: 20, paddingVertical: 10,
    flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between",
    alignItems: "center", gap: 8,
  },
  titulo: { color: "#f3f6f2", fontSize: 29, fontWeight: "700" },
  subtitulo: { color: "#f3f6f2", fontSize: 25, fontWeight: "700", textAlign: "center" },
  visor: { flex: 1, backgroundColor: "#070908" },
  avisoVisor: { alignItems: "center", justifyContent: "center", padding: 24 },
  permiso: { flex: 1, justifyContent: "center", alignItems: "center", padding: 28, gap: 18 },
  pie: { paddingHorizontal: 20, paddingVertical: 16, gap: 12 },
  estado: { color: "#b4c3bc", fontSize: 14, textAlign: "center" },
  textoGrabando: { color: "#ffa99f", fontWeight: "700" },
  modos: { flexDirection: "row", justifyContent: "center", gap: 8 },
  accionesRevision: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  boton: {
    minHeight: 46, paddingHorizontal: 17, paddingVertical: 10, borderRadius: 12,
    borderWidth: 1, borderColor: "#3c4a44", alignItems: "center", justifyContent: "center",
    backgroundColor: "#202a26",
  },
  botonDestacado: { backgroundColor: "#c6f6ab", borderColor: "#c6f6ab" },
  botonSeleccionado: { backgroundColor: "#31463a", borderColor: "#87b798" },
  botonDetener: { backgroundColor: "#ffa99f", borderColor: "#ffa99f" },
  botonAtenuado: { opacity: 0.48 },
  textoBoton: { color: "#f3f6f2", fontSize: 16, fontWeight: "700", textAlign: "center" },
  textoDestacado: { color: "#141b16" },
});
