import styled from "styled-components/native";

export const CardContainer = styled.View`
    width: 100%;
    border-bottom-width: 1px;
    border-top-width: 1px;
    border-color: #e3e5eb;
    border-radius: 10px;
    background-color: #fff;
`;

export const Title = styled.Text`
    font-family: Inter;
    font-weight: 700;
    font-size: 14px;
    line-height: 24px;
    color: #1d1e22;
`;

export const Header = styled(styled.View``)`
  flex-direction: row;
  width: 100%;
  min-height: 56px;

  padding: 8px 16px;

  align-items: center;
  justify-content: space-between;
`;

export const Body = styled(styled.View``)`
  flex-direction: column;
  justify-content: start;
  width: 100%;

  padding: 8px 16px;
  gap: 4px;
`;