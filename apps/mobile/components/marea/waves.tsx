import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { useMarea } from "./theme";

const CARD_WAVES = [86.5, 95.5, 104.5, 113.5, 122.5, 131.5, 140.5];
const CARD_WINK = 113.5;

function cardWave(x: number): string {
  return `M${x} -3.6C${x - 1.3} 41.1 ${x - 10.5} 52 ${x - 38.3} 62.9S${x - 76.5} 84.7 ${x - 87.1} 124.6`;
}

/** The tide in the top right corner of the number card. */
export function CardWaves() {
  const { colors } = useMarea();
  return (
    <View pointerEvents="none" style={styles.card}>
      <Svg width={132} height={121} viewBox="0 0 132 121" fill="none">
        {CARD_WAVES.map((x) => (
          <Path
            key={x}
            d={cardWave(x)}
            stroke={x === CARD_WINK ? colors.wink : colors.cyanDeep}
            strokeWidth={2}
          />
        ))}
      </Svg>
    </View>
  );
}

const PAGE_WAVES = [274.3, 294.3, 314.3, 334.3, 354.3, 374.3, 394.3, 414.3, 434.3];
const PAGE_WINK = 354.3;
/** Size the page waves were drawn at. */
const PAGE_WIDTH = 412;
const PAGE_HEIGHT = 420;

function pageWave(x: number): string {
  return `M${x} -12.6C${x - 4.1} 142.8 ${x - 32.9} 180.6 ${x - 119.5} 218.4S${x - 313.1} 294 ${x - 436.7} 432.6`;
}

/** The tide behind the title of the access and invitation screens. */
export function PageWaves({ height = PAGE_HEIGHT }: { height?: number }) {
  const { colors } = useMarea();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { height }]}>
      <Svg
        width="100%"
        height={height}
        viewBox={`0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}`}
        preserveAspectRatio="none"
        fill="none"
      >
        {PAGE_WAVES.map((x) => (
          <Path
            key={x}
            d={pageWave(x)}
            stroke={x === PAGE_WINK ? colors.wink : colors.cyan}
            strokeWidth={2.25}
          />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { position: "absolute", top: 0, right: 0 },
});
