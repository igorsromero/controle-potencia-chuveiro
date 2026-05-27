import React, { useState } from 'react';
import { Dimensions, Text, View, StyleSheet } from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import { Card } from '../Card/Card';

interface LineChartComponentProps {
  title: string;
  data: number[];
  fill: string;
  labels: string[];
  suffix?: string;
  horizontalPadding?: number;
}

interface TooltipState {
  x: number;
  y: number;
  value: number;
  visible: boolean;
}

export const LineChartComponent: React.FC<LineChartComponentProps> = ({
  title,
  data,
  fill,
  labels,
  suffix = '',
  horizontalPadding = 64,
}) => {
  const screenWidth = Dimensions.get('window').width;
  const chartWidth = screenWidth - horizontalPadding;
  
  const [tooltip, setTooltip] = useState<TooltipState>({
    x: 0,
    y: 0,
    value: 0,
    visible: false,
  });

  const handleDataPointClick = (pointData: {
    index: number;
    value: number;
    x: number;
    y: number;
  }) => {
    setTooltip({
      x: pointData.x,
      y: pointData.y,
      value: pointData.value,
      visible: true,
    });

    setTimeout(() => {
      setTooltip((prev) => ({ ...prev, visible: false }));
    }, 2000);
  };

  return (
    <Card title={title}>
      <View>
        <LineChart
          data={{
            labels,
            datasets: [{ data }],
          }}
          width={chartWidth}
          height={220}
          yAxisLabel=""
          yAxisSuffix={suffix}
          fromZero
          onDataPointClick={handleDataPointClick}
          chartConfig={{
            backgroundGradientFrom: '#fff',
            backgroundGradientTo: '#fff',
            decimalPlaces: 0,
            color: () => fill,
            labelColor: () => 'gray',
            propsForDots: {
              r: '4',
              strokeWidth: '2',
              stroke: fill,
            },
            propsForBackgroundLines: {
              stroke: '#eee',
            },
          }}
          bezier
          style={{
            borderRadius: 8,
          }}
        />
        {tooltip.visible && (
          <View
            style={[
              styles.tooltip,
              {
                left: tooltip.x - 25,
                top: tooltip.y - 35,
                backgroundColor: fill,
              },
            ]}
          >
            <Text style={styles.tooltipText}>
              {tooltip.value}{suffix}
            </Text>
          </View>
        )}
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  tooltip: {
    position: 'absolute',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tooltipText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 12,
  },
});
