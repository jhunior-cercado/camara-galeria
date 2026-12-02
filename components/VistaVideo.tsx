import { StyleSheet } from "react-native";
import { VideoView, useVideoPlayer } from "expo-video";

export function VistaVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri);

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      nativeControls
    />
  );
}
