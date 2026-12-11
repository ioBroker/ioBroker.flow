/**
 * The parts of the node inspector that go beyond "which state, which unit": how the value is shown,
 * rules that change the node with it, and a colour scale.
 */
import React from 'react';
import { Box, Button, IconButton, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { Add, Clear, Image as ImageIcon } from '@mui/icons-material';

import {
    GRADIENT_COLD,
    GRADIENT_HOT,
    isSrcState,
    switchText,
    withSwitchText,
    type FlowConfig,
    type FlowNode,
    type NodeRule,
} from '@flow/core';

import { CheckRow, ColorRow, NumberField, Row, Section, SelectRow, TextFieldRow } from './fields';
import { IconPickerDialog, IconPreview } from './IconPicker';
import { kpiLabel } from './labels';
import { SourceField } from './SourceField';
import type { EditorContext } from './types';

interface ExtrasProps {
    config: FlowConfig;
    node: FlowNode;
    patch: (values: Partial<FlowNode>) => void;
    context: EditorContext;
    /** The node's colour, for previews */
    color: string;
}

const OPERATORS: NodeRule['op'][] = ['<', '<=', '>', '>=', '==', '!='];
/** What the two fields of a switch write; the list below them holds everything else */
const SWITCH_KEYS = ['true', '1', 'false', '0'];
const KPIS = ['none', 'autarky', 'selfConsumption'] as const;

/**
 * The words for a switch, right under the source -- the same two fields an extra value has.
 *
 * The four keys they write live here and not in the list below, which is for everything else a state
 * may say: a status, a mode, an error number.
 */
export function SwitchTextFields(props: {
    node: FlowNode;
    patch: (values: Partial<FlowNode>) => void;
    context: EditorContext;
}): React.JSX.Element {
    const { node, patch, context } = props;
    return (
        <Row>
            <TextFieldRow
                label={context.t('insp_badge_true')}
                value={switchText(node.textMap, true)}
                onChange={text => patch({ textMap: withSwitchText(node.textMap, true, text) })}
            />
            <TextFieldRow
                label={context.t('insp_badge_false')}
                value={switchText(node.textMap, false)}
                onChange={text => patch({ textMap: withSwitchText(node.textMap, false, text) })}
            />
        </Row>
    );
}

/** What the node shows where its number would be: a number, the state as text, or nothing */
export function DisplaySelect(props: {
    node: FlowNode;
    patch: (values: Partial<FlowNode>) => void;
    context: EditorContext;
}): React.JSX.Element {
    const { node, patch, context } = props;
    return (
        <>
            <SelectRow
                label={context.t('insp_display')}
                value={node.display ?? 'number'}
                options={(['number', 'text', 'none'] as const).map(value => ({
                    value,
                    label: context.t(`display_${value}`),
                }))}
                onChange={display => patch({ display: display === 'number' ? undefined : display })}
            />
            {node.display === 'none' ? (
                <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block', mt: 0.5 }}
                >
                    {context.t('insp_display_none_hint')}
                </Typography>
            ) : null}
        </>
    );
}

/** The kinds that work a value out of their connections, see `deriveNodeValue` in the core */
const DERIVING = new Set<FlowNode['kind']>(['source', 'sink', 'grid', 'storage', 'bus']);

/**
 * What a node without a state of its own shows instead, under its empty source. Without it the house
 * in the middle of a diagram is a number nobody can trace back -- and before consumers counted as
 * part of the house, it was a 0 W that looked like a fault.
 */
export function DerivedHint(props: { node: FlowNode; context: EditorContext }): React.JSX.Element | null {
    const { node, context } = props;
    const own = node.value && (!isSrcState(node.value) || node.value.oid);
    // A key figure replaces the value, so what the lines would give is not what the node shows
    if (own || node.kpi || !DERIVING.has(node.kind)) {
        return null;
    }
    return (
        <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mt: -1, mb: 1.5 }}
        >
            {context.t(`insp_derived_${node.kind}`)}
        </Typography>
    );
}

/**
 * Words for the other values a state may have -- a status, a mode, an error number. The two words
 * of a switch have their own fields up at the source; this list is the rest.
 */
export function TextMapList(props: {
    node: FlowNode;
    patch: (values: Partial<FlowNode>) => void;
    context: EditorContext;
}): React.JSX.Element {
    const { node, patch, context } = props;
    const map = Object.entries(node.textMap || {}).filter(([raw]) => !SWITCH_KEYS.includes(raw));

    const setMap = (entries: [string, string][]): void => {
        const switched = Object.entries(node.textMap || {}).filter(([raw]) => SWITCH_KEYS.includes(raw));
        const next = Object.fromEntries([...switched, ...entries]);
        patch({ textMap: Object.keys(next).length ? next : undefined });
    };

    return (
        <Box sx={{ mt: 1 }}>
            <Typography
                variant="caption"
                color="text.secondary"
            >
                {context.t('insp_text_map')}
            </Typography>
            {map.map(([raw, text], index) => (
                <Stack
                    key={index}
                    direction="row"
                    spacing={1}
                    sx={{ alignItems: 'flex-end' }}
                >
                    <TextField
                        variant="standard"
                        size="small"
                        label={context.t('insp_text_map_raw')}
                        value={raw}
                        onChange={event =>
                            setMap(map.map((entry, i) => (i === index ? [event.target.value, entry[1]] : entry)))
                        }
                        sx={{ width: 90 }}
                    />
                    <TextField
                        variant="standard"
                        size="small"
                        fullWidth
                        label={context.t('insp_text_map_text')}
                        value={text}
                        onChange={event =>
                            setMap(map.map((entry, i) => (i === index ? [entry[0], event.target.value] : entry)))
                        }
                    />
                    <IconButton
                        size="small"
                        onClick={() => setMap(map.filter((_entry, i) => i !== index))}
                    >
                        <Clear fontSize="small" />
                    </IconButton>
                </Stack>
            ))}
            <Button
                size="small"
                startIcon={<Add />}
                onClick={() => setMap([...map, [`${map.length}`, '']])}
            >
                {context.t('insp_text_map_add')}
            </Button>
        </Box>
    );
}

/** The key figure, today's energy, the translations, and when the value counts as stale */
export function ValueDisplayFields(props: ExtrasProps): React.JSX.Element {
    const { config, node, patch, context } = props;
    const map = Object.entries(node.textMap || {}).filter(([raw]) => !SWITCH_KEYS.includes(raw));

    return (
        <>
            <SelectRow
                label={context.t('insp_kpi')}
                value={node.kpi ?? 'none'}
                options={KPIS.map(value => ({ value, label: kpiLabel(value, config, context.t) }))}
                onChange={kpi => patch({ kpi: kpi === 'none' ? undefined : kpi })}
            />
            {node.kpi ? (
                <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block', mt: 0.5 }}
                >
                    {context.t('insp_kpi_hint')}
                </Typography>
            ) : null}

            {node.display === 'text' || map.length ? (
                <TextMapList
                    node={node}
                    patch={patch}
                    context={context}
                />
            ) : null}

            <CheckRow
                label={context.t('insp_energy_today')}
                value={!!node.energyToday}
                onChange={checked =>
                    patch({ energyToday: checked ? { label: context.t('insp_energy_today_label') } : undefined })
                }
            />
            {node.energyToday ? (
                <>
                    <TextFieldRow
                        label={context.t('insp_energy_today_prefix')}
                        value={node.energyToday.label}
                        onChange={label => patch({ energyToday: { ...node.energyToday, label: label ?? '' } })}
                    />
                    <SourceField
                        label={context.t('insp_energy_today_src')}
                        value={node.energyToday.src}
                        clearable
                        context={context}
                        onChange={src => patch({ energyToday: { ...node.energyToday, src } })}
                    />
                    <Typography
                        variant="caption"
                        color="text.secondary"
                    >
                        {context.t(node.energyToday.src ? 'insp_energy_today_src_hint' : 'insp_energy_today_hint')}
                    </Typography>
                </>
            ) : null}

            <NumberField
                label={context.t('insp_stale_after')}
                value={node.staleAfter}
                placeholder={config.defaults?.staleAfter ?? '-'}
                min={0}
                helperText={context.t('insp_stale_after_hint')}
                onChange={staleAfter => patch({ staleAfter })}
            />
        </>
    );
}

/** One rule: condition, and what changes while it holds */
function RuleRow(props: {
    rule: NodeRule;
    index: number;
    onChange: (rule: NodeRule) => void;
    onRemove: () => void;
    context: EditorContext;
    color: string;
}): React.JSX.Element {
    const { rule, index, onChange, onRemove, context, color } = props;
    const [iconOpen, setIconOpen] = React.useState(false);
    /**
     * While the field has focus its text belongs to the input, not to the rule. Without that "0," is
     * impossible: the comma makes no difference to `Number`, the rule would store 0, and the next
     * render would write that 0 back over the character just typed.
     */
    const [draft, setDraft] = React.useState<string | null>(null);

    return (
        <Box
            sx={{
                p: 1,
                mb: 1,
                borderRadius: 1,
                border: theme => `1px solid ${theme.palette.divider}`,
            }}
        >
            <Stack
                direction="row"
                spacing={1}
                sx={{ alignItems: 'flex-end' }}
            >
                <Typography
                    variant="caption"
                    sx={{ pb: 0.75, minWidth: 40 }}
                >
                    {context.t('insp_rule_when')}
                </Typography>
                <Box sx={{ width: 70 }}>
                    <SelectRow
                        label=""
                        value={rule.op}
                        options={OPERATORS.map(op => ({ value: op, label: op }))}
                        onChange={op => onChange({ ...rule, op })}
                    />
                </Box>
                <TextField
                    variant="standard"
                    size="small"
                    fullWidth
                    label={context.t('insp_rule_value')}
                    value={draft ?? rule.value}
                    onFocus={() => setDraft(`${rule.value}`)}
                    onChange={event => {
                        const text = event.target.value;
                        setDraft(text);
                        const number = Number(text.replace(',', '.'));
                        // Numbers stay numbers, so "< 20" compares numerically; anything else is a text
                        onChange({ ...rule, value: text.trim() !== '' && Number.isFinite(number) ? number : text });
                    }}
                    onBlur={() => setDraft(null)}
                    slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                />
                <IconButton
                    size="small"
                    onClick={onRemove}
                >
                    <Clear fontSize="small" />
                </IconButton>
            </Stack>
            <ColorRow
                id={`ef-rule-color-${index}`}
                label={context.t('insp_rule_color')}
                value={rule.color}
                fallback={color}
                onChange={value => onChange({ ...rule, color: value })}
            />
            <Stack
                direction="row"
                spacing={1}
                sx={{ alignItems: 'center', mt: 1 }}
            >
                <Tooltip title={context.t('insp_rule_icon')}>
                    <Button
                        size="small"
                        variant="outlined"
                        onClick={() => setIconOpen(true)}
                        startIcon={
                            rule.icon ? (
                                <IconPreview
                                    name={rule.icon}
                                    color={rule.color || color}
                                    size={18}
                                />
                            ) : (
                                <ImageIcon />
                            )
                        }
                    >
                        {rule.icon ? context.t('insp_rule_icon') : context.t('insp_rule_no_icon')}
                    </Button>
                </Tooltip>
                {rule.icon ? (
                    <IconButton
                        size="small"
                        onClick={() => onChange({ ...rule, icon: undefined })}
                    >
                        <Clear fontSize="small" />
                    </IconButton>
                ) : null}
                <Box sx={{ flex: 1 }} />
                <CheckRow
                    label={context.t('insp_rule_blink')}
                    value={rule.blink}
                    onChange={blink => onChange({ ...rule, blink: blink || undefined })}
                />
            </Stack>
            <IconPickerDialog
                open={iconOpen}
                value={rule.icon}
                color={rule.color || color}
                context={context}
                onClose={() => setIconOpen(false)}
                onChange={icon => onChange({ ...rule, icon })}
            />
        </Box>
    );
}

/** The node's rules, first match wins */
export function RulesSection(props: ExtrasProps): React.JSX.Element {
    const { node, patch, context, color } = props;
    const rules = node.rules || [];
    const setRules = (next: NodeRule[]): void => patch({ rules: next.length ? next : undefined });

    return (
        <Section title={context.t('insp_rules')}>
            {rules.map((rule, index) => (
                <RuleRow
                    key={index}
                    rule={rule}
                    index={index}
                    color={color}
                    context={context}
                    onChange={next => setRules(rules.map((item, i) => (i === index ? next : item)))}
                    onRemove={() => setRules(rules.filter((_item, i) => i !== index))}
                />
            ))}
            <Button
                size="small"
                startIcon={<Add />}
                onClick={() => setRules([...rules, { op: '<', value: 0 }])}
            >
                {context.t('insp_rule_add')}
            </Button>
            <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', mt: 0.5 }}
            >
                {context.t('insp_rules_hint')}
            </Typography>
        </Section>
    );
}

/** Colour the node green to red by a value -- a price, a load */
export function ColorScaleSection(props: ExtrasProps): React.JSX.Element {
    const { node, patch, context } = props;
    const scale = node.colorScale;

    return (
        <Section title={context.t('insp_color_scale')}>
            <SourceField
                label={context.t('insp_color_scale_source')}
                value={scale?.src}
                sameAsValue
                clearable
                context={context}
                onChange={src =>
                    patch({ colorScale: src ? { min: scale?.min ?? 0, max: scale?.max ?? 1, src } : undefined })
                }
            />
            {scale ? (
                <Row>
                    <NumberField
                        label={context.t('insp_color_scale_min')}
                        value={scale.min}
                        onChange={min => patch({ colorScale: { ...scale, min: min ?? 0 } })}
                    />
                    <NumberField
                        label={context.t('insp_color_scale_max')}
                        value={scale.max}
                        onChange={max => patch({ colorScale: { ...scale, max: max ?? 1 } })}
                    />
                </Row>
            ) : null}
            <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', mt: 0.5 }}
            >
                {context.t('insp_color_scale_hint')}
            </Typography>
        </Section>
    );
}

/**
 * Warm at the top, cold at the bottom: a buffer, a hot water tank -- or, for a node without a body,
 * its symbol, which is how a radiator reads as warm.
 */
export function GradientSection(props: ExtrasProps): React.JSX.Element {
    const { node, patch, context } = props;
    const gradient = node.gradient;

    return (
        <Section title={context.t('insp_gradient')}>
            <CheckRow
                label={context.t('insp_gradient_on')}
                value={!!gradient}
                // The usual top is the temperature the node already shows
                onChange={checked =>
                    patch({ gradient: checked ? { top: node.value ? { same: 'value' } : undefined } : undefined })
                }
            />
            {gradient ? (
                <>
                    <SourceField
                        label={context.t('insp_gradient_top')}
                        value={gradient.top}
                        sameAsValue
                        clearable
                        context={context}
                        onChange={top => patch({ gradient: { ...gradient, top } })}
                    />
                    <SourceField
                        label={context.t('insp_gradient_bottom')}
                        value={gradient.bottom}
                        sameAsValue
                        clearable
                        context={context}
                        onChange={bottom => patch({ gradient: { ...gradient, bottom } })}
                    />
                    <Row>
                        <NumberField
                            label={context.t('insp_gradient_cold')}
                            value={gradient.cold}
                            placeholder={GRADIENT_COLD}
                            onChange={cold => patch({ gradient: { ...gradient, cold } })}
                        />
                        <NumberField
                            label={context.t('insp_gradient_hot')}
                            value={gradient.hot}
                            placeholder={GRADIENT_HOT}
                            onChange={hot => patch({ gradient: { ...gradient, hot } })}
                        />
                    </Row>
                </>
            ) : null}
            <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', mt: 0.5 }}
            >
                {context.t('insp_gradient_hint')}
            </Typography>
        </Section>
    );
}
