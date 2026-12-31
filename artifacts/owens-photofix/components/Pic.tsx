// A picture that comes from the website, so it can be changed there without a new app version.
// The copy inside the app shows first, and stays if there's no signal.
import React, { useState } from "react";
import { Image, type ImageStyle, type StyleProp } from "react-native";
import { LOCAL } from "@/constants/pictures";
import { APP_IMG } from "@/lib/region";

export function Pic({ file, local, style, label }: { file: string; local?: number; style: StyleProp<ImageStyle>; label?: string }) {
  const [failed, setFailed] = useState(false);
  const own = local ?? LOCAL[file];
  return (
    <Image
      source={failed && own ? own : { uri: APP_IMG + file }}
      defaultSource={own}
      onError={() => setFailed(true)}
      style={style}
      resizeMode="cover"
      accessibilityLabel={label}
      accessible={!!label}
    />
  );
}
