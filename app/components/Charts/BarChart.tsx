import React from 'react';
import { BarChart } from 'react-native-chart-kit';
import { Dimensions } from 'react-native';
import { Card } from '../Card/Card';

interface BarChartComponentProps {
    title: string;
    data: number[];
    fill: string;
    labels: string[];
    suffix?: string;
}

export const BarChartComponent: React.FC<BarChartComponentProps> = ({
    title,
    data,
    fill,
    labels,
    suffix = '',
}) => {
    const screenWidth = Dimensions.get('window').width;
    const chartWidth = screenWidth - 64;

    return (
        <Card title={title}>
            <BarChart
                data={{
                    labels,
                    datasets: [
                        {
                            data,
                        },
                    ],
                }}
                width={chartWidth}
                height={220}
                yAxisLabel=""
                yAxisSuffix={suffix}
                fromZero={true}
                chartConfig={{
                    backgroundGradientFrom: '#fff',
                    backgroundGradientTo: '#fff',
                    decimalPlaces: 0,
                    color: () => fill,
                    labelColor: () => 'gray',
                    barPercentage: 0.5,
                    propsForBackgroundLines: {
                        stroke: '#eee',
                    },
                }}
                style={{
                    borderRadius: 8,
                }}
            />
        </Card>
    );
};
