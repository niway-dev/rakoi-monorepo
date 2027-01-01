import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { useMarea } from "./theme";

const CARD_HEIGHT = 121;
/** The fourth wave of the card is the pink one. */
const CARD_WINK = 3;
const CARD_TIDE = {
  regular: { width: 132, first: 86.5, step: 9 },
  narrow: { width: 96, first: 61.6, step: 7 },
};

function cardWave(x: number, width: number): string {
  const k = width / CARD_TIDE.regular.width;
  return `M${x} -3.6C${x - 1.3 * k} 41.1 ${x - 10.5 * k} 52 ${x - 38.3 * k} 62.9S${x - 76.5 * k} 84.7 ${x - 87.1 * k} 124.6`;
}

/** The tide in the top right corner of the number card. */
export function CardWaves({ narrow = false }: { narrow?: boolean }) {
  const { colors } = useMarea();
  const { width, first, step } = CARD_TIDE[narrow ? "narrow" : "regular"];
  return (
    <View pointerEvents="none" style={styles.card}>
      <Svg width={width} height={CARD_HEIGHT} viewBox={`0 0 ${width} ${CARD_HEIGHT}`} fill="none">
        {Array.from({ length: 7 }, (_, i) => (
          <Path
            key={i}
            d={cardWave(first + step * i, width)}
            stroke={i === CARD_WINK ? colors.wink : colors.cyanDeep}
            strokeWidth={2}
          />
        ))}
      </Svg>
    </View>
  );
}

const PAGE_WAVES = [274.3, 294.3, 314.3, 334.3, 354.3, 374.3, 394.3, 414.3, 434.3];
const PAGE_WINK = 354.3;
/** Width the page waves were drawn at, and the height they cover by default. */
const PAGE_WIDTH = 412;
const PAGE_HEIGHT = 420;

/** The curve keeps its proportions to the height it covers. */
function pageWave(x: number, height: number): string {
  const y = (ratio: number) => height * ratio;
  return `M${x} ${y(-0.03)}C${x - 4.1} ${y(0.34)} ${x - 32.9} ${y(0.43)} ${x - 119.5} ${y(0.52)}S${x - 313.1} ${y(0.7)} ${x - 436.7} ${y(1.03)}`;
}

/** The tide behind the title of the access and invitation screens. */
export function PageWaves({ height = PAGE_HEIGHT }: { height?: number }) {
  const { colors } = useMarea();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { height }]}>
      <Svg
        width="100%"
        height={height}
        viewBox={`0 0 ${PAGE_WIDTH} ${height}`}
        preserveAspectRatio="none"
        fill="none"
      >
        {PAGE_WAVES.map((x) => (
          <Path
            key={x}
            d={pageWave(x, height)}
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
