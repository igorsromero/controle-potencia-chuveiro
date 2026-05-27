export type TemperatureData = {
    date: string;
    temperature: number;
};

export type HistoryData = {
    id: number;
    temperatures: TemperatureData[];
    qtdLiters: number;
    startDate: string;
    endDate: string;
};

export type HistoryCardProps = {
    data: HistoryData;
};

export type HistoryDetailsData = {
    data: TemperatureData[];
};