import React, { useCallback, useEffect, useRef } from "react";
import { ScrollView, View, type ScrollViewProps } from "react-native";

type Props<T extends { id: string }> = Omit<ScrollViewProps, "children"> & {
  items: readonly T[];
  selected: string;
  renderItem: (item: T) => React.ReactNode;
};

/** A sideways row of choices that slides along so the chosen one is never hidden off the edge. */
export function PickerRow<T extends { id: string }>({ items, selected, renderItem, ...props }: Props<T>) {
  const scroller = useRef<ScrollView>(null);
  const spots = useRef<Record<string, { x: number; width: number }>>({});
  const viewWidth = useRef(0);
  const contentWidth = useRef(0);
  const offset = useRef(0);

  const reveal = useCallback(() => {
    const spot = spots.current[selected];
    const view = viewWidth.current;
    if (!spot || !view || !contentWidth.current) return;
    if (spot.x >= offset.current && spot.x + spot.width <= offset.current + view) return;
    const centred = spot.x - (view - spot.width) / 2;
    const x = Math.max(0, Math.min(centred, contentWidth.current - view));
    scroller.current?.scrollTo({ x, animated: true });
  }, [selected]);

  useEffect(reveal, [reveal]);

  return (
    <ScrollView
      {...props}
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={32}
      onScroll={(e) => {
        offset.current = e.nativeEvent.contentOffset.x;
      }}
      onLayout={(e) => {
        viewWidth.current = e.nativeEvent.layout.width;
        reveal();
      }}
      onContentSizeChange={(width) => {
        contentWidth.current = width;
        reveal();
      }}
    >
      {items.map((item) => (
        <View
          key={item.id}
          style={{ flexDirection: "row" }}
          onLayout={(e) => {
            spots.current[item.id] = e.nativeEvent.layout;
            if (item.id === selected) reveal();
          }}
        >
          {renderItem(item)}
        </View>
      ))}
    </ScrollView>
  );
}
