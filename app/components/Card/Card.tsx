import { ReactNode } from 'react';
import { Body, CardContainer, Header, Title } from './styles';

export type CardProps = {
    title: string;
    children: ReactNode;
    SidePanel?: ReactNode;
};

export function Card({
    title,
    children,
    SidePanel
}: CardProps) {
    return (
        <CardContainer>
            <Header>
                <Title>{title}</Title>
                {SidePanel}
            </Header>
            <Body>
                {children}
            </Body>
        </CardContainer>
    )
};
