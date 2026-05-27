import { TemperatureData } from "@/app/types/types";

export function getAverageTemperature(temperatures: TemperatureData[]): number {
    const totalTemperature = temperatures.reduce((sum, temp) => sum + temp.temperature, 0);
    const average = totalTemperature / temperatures.length;

    return parseFloat(average.toFixed(2));
}
